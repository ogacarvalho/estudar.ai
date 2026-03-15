import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

const LESSON_CONTENT_STATUSES_IN_FLIGHT: Array<"pending" | "running"> = ["pending", "running"];

function isInFlightStatus(status: string | null | undefined): status is "pending" | "running" {
  return status === "pending" || status === "running";
}

function parseOptionalString(value: unknown): string | undefined {
  const parsed = String(value ?? "").trim();
  return parsed || undefined;
}

function parseBoolean(value: unknown, fallback = false): boolean {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parsePrefetchCount(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(0, Math.min(3, parsed));
}

function parsePositiveEnvInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.trunc(parsed);
}

async function findExistingLessonContentJob(lessonId: string) {
  return prisma.generationJob.findFirst({
    where: {
      idempotencyKey: `catalog:lesson_content:${lessonId}`
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true }
  });
}

async function enqueueCatalogLessonContentJob(input: {
  lessonId: string;
  provider?: string;
  model?: string;
  priority: number;
  availableAt?: Date;
}): Promise<{ job: { id: string }; created: boolean }> {
  const idempotencyKey = `catalog:lesson_content:${input.lessonId}`;

  try {
    const job = await prisma.generationJob.create({
      data: {
        targetType: "lesson",
        targetId: input.lessonId,
        stage: "lesson_content",
        status: "pending",
        provider: input.provider,
        model: input.model,
        maxAttempts: 5,
        priority: input.priority,
        availableAt: input.availableAt,
        idempotencyKey
      },
      select: { id: true }
    });

    return { job, created: true };
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }

    const existing = await prisma.generationJob.findFirst({
      where: {
        idempotencyKey
      },
      orderBy: { createdAt: "desc" },
      select: { id: true }
    });

    if (!existing) {
      throw error;
    }

    return { job: existing, created: false };
  }
}

export async function POST(request: Request, context: { params: Promise<{ lessonId: string }> }) {
  try {
    const { lessonId } = await context.params;
    const parsedLessonId = parseResourceId(lessonId, "lessonId");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const provider = parseOptionalString(body.provider);
    const model = parseOptionalString(body.model);
    const prefetchNext = parseBoolean(body.prefetchNext, true);
    const prefetchCount = parsePrefetchCount(body.prefetchCount, 1);
    const variantInFlightLimit = parsePositiveEnvInt(process.env.CATALOG_LESSON_MAX_IN_FLIGHT_PER_VARIANT, 8);
    const globalInFlightLimit = parsePositiveEnvInt(process.env.CATALOG_LESSON_MAX_IN_FLIGHT_GLOBAL, 80);

    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: parsedLessonId },
      include: {
        content: true,
        module: {
          select: {
            id: true,
            courseVersionId: true,
            lessons: {
              where: { status: { not: "archived" } },
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                sortOrder: true,
                content: { select: { id: true, markdown: true } }
              }
            }
          }
        }
      }
    });

    if (!lesson) {
      return Response.json(
        {
          error: "Licao nao encontrada.",
          code: "NOT_FOUND"
        },
        { status: 404 }
      );
    }

    if (lesson.status === "archived") {
      throw validationError("Licao arquivada nao pode gerar conteudo.");
    }

    if (lesson.content?.markdown?.trim()) {
      return Response.json(
        {
          status: "already_generated",
          lessonId: parsedLessonId,
          prefetchScheduled: 0
        },
        { status: 200 }
      );
    }

    const existingMain = await findExistingLessonContentJob(parsedLessonId);
    if (existingMain && isInFlightStatus(existingMain.status)) {
      return Response.json(
        {
          job: { id: existingMain.id },
          prefetchScheduled: 0
        },
        { status: 202 }
      );
    }

    const variantLessons = await prisma.catalogLesson.findMany({
      where: {
        module: {
          courseVersionId: lesson.module.courseVersionId
        },
        status: { not: "archived" }
      },
      select: { id: true }
    });
    const allVariantLessonIds = variantLessons.map((item) => item.id);
    const [variantInFlight, globalInFlight] = await Promise.all([
      prisma.generationJob.count({
        where: {
          stage: "lesson_content",
          targetType: "lesson",
          status: { in: LESSON_CONTENT_STATUSES_IN_FLIGHT },
          targetId: { in: allVariantLessonIds }
        }
      }),
      prisma.generationJob.count({
        where: {
          stage: "lesson_content",
          targetType: "lesson",
          status: { in: LESSON_CONTENT_STATUSES_IN_FLIGHT }
        }
      })
    ]);

    if (variantInFlight >= variantInFlightLimit || globalInFlight >= globalInFlightLimit) {
      return Response.json(
        {
          error: "Fila de geracao em alta carga. Tente novamente em instantes.",
          code: "TOO_MANY_REQUESTS",
          details: {
            variantInFlight,
            variantInFlightLimit,
            globalInFlight,
            globalInFlightLimit
          }
        },
        { status: 429 }
      );
    }

    const main = await enqueueCatalogLessonContentJob({
      lessonId: parsedLessonId,
      provider,
      model,
      priority: 1
    });

    let scheduledPrefetch = 0;
    if (prefetchNext && prefetchCount > 0) {
      const remainingVariantSlots = Math.max(0, variantInFlightLimit - (variantInFlight + 1));
      const remainingGlobalSlots = Math.max(0, globalInFlightLimit - (globalInFlight + 1));
      const allowedPrefetch = Math.max(0, Math.min(prefetchCount, remainingVariantSlots, remainingGlobalSlots));

      const currentIndex = lesson.module.lessons.findIndex((item) => item.id === parsedLessonId);
      if (currentIndex >= 0 && allowedPrefetch > 0) {
        const candidates = lesson.module.lessons
          .slice(currentIndex + 1)
          .filter((item) => !item.content?.markdown?.trim())
          .slice(0, allowedPrefetch);

        for (let i = 0; i < candidates.length; i += 1) {
          const candidate = candidates[i];
          const availableAt = new Date(Date.now() + (i + 1) * 15_000);
          const prefetch = await enqueueCatalogLessonContentJob({
            lessonId: candidate.id,
            provider,
            model,
            priority: -1,
            availableAt
          });
          if (prefetch.created) scheduledPrefetch += 1;
        }
      }
    }

    return Response.json(
      {
        job: main.job,
        prefetchScheduled: scheduledPrefetch
      },
      { status: 202 }
    );
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
