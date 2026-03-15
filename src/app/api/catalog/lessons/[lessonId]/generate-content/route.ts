import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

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

    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: parsedLessonId },
      include: {
        content: true,
        module: {
          select: {
            id: true,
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

    const main = await enqueueCatalogLessonContentJob({
      lessonId: parsedLessonId,
      provider,
      model,
      priority: 1
    });

    let scheduledPrefetch = 0;
    if (prefetchNext && prefetchCount > 0) {
      const currentIndex = lesson.module.lessons.findIndex((item) => item.id === parsedLessonId);
      if (currentIndex >= 0) {
        const candidates = lesson.module.lessons
          .slice(currentIndex + 1)
          .filter((item) => !item.content?.markdown?.trim())
          .slice(0, prefetchCount);

        for (let i = 0; i < candidates.length; i += 1) {
          const candidate = candidates[i];
          const availableAt = new Date(Date.now() + (i + 1) * 15_000);
          const prefetch = await enqueueCatalogLessonContentJob({
            lessonId: candidate.id,
            provider,
            model,
            priority: 0,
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
