import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

type ExportFormat = "pdf" | "epub";

function parseExportFormat(value: unknown): ExportFormat {
  const parsed = String(value ?? "").trim().toLowerCase();
  if (parsed === "pdf" || parsed === "epub") return parsed;
  throw validationError("format deve ser pdf ou epub.");
}

function parseOptionalString(value: unknown): string | undefined {
  const parsed = String(value ?? "").trim();
  return parsed || undefined;
}

export async function POST(request: Request, context: { params: Promise<{ lessonId: string }> }) {
  try {
    const { lessonId } = await context.params;
    const parsedLessonId = parseResourceId(lessonId, "lessonId");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const format = parseExportFormat(body.format);
    const provider = parseOptionalString(body.provider) || "internal";
    const model = format;
    const kind = format === "pdf" ? "pdf" : "epub";

    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: parsedLessonId },
      include: {
        content: true
      }
    });

    if (!lesson?.content?.markdown?.trim()) {
      throw validationError("A licao precisa ter conteudo antes de gerar export.");
    }

    const existingAsset = await prisma.asset.findFirst({
      where: {
        kind,
        status: "succeeded",
        createdByJob: {
          is: {
            stage: "tts",
            targetType: "lesson_export",
            targetId: parsedLessonId,
            model: format,
            status: "succeeded"
          }
        }
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        publicUrl: true,
        path: true
      }
    });

    if (existingAsset) {
      return Response.json(
        {
          status: "already_generated",
          lessonId: parsedLessonId,
          format,
          assetUrl: existingAsset.publicUrl || existingAsset.path
        },
        { status: 200 }
      );
    }

    const idempotencyKey = `export:${format}:lesson:${parsedLessonId}`;

    try {
      const job = await prisma.generationJob.create({
        data: {
          targetType: "lesson_export",
          targetId: parsedLessonId,
          stage: "tts",
          status: "pending",
          provider,
          model,
          maxAttempts: 5,
          priority: 0,
          idempotencyKey
        },
        select: { id: true, status: true }
      });

      return Response.json({ job, format }, { status: 202 });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }

      const existingJob = await prisma.generationJob.findFirst({
        where: { idempotencyKey },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true }
      });

      if (!existingJob) throw error;
      return Response.json({ job: existingJob, format }, { status: 202 });
    }
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
