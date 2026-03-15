import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

function parseOptionalString(value: unknown): string | undefined {
  const parsed = String(value ?? "").trim();
  return parsed || undefined;
}

export async function POST(request: Request, context: { params: Promise<{ lessonId: string }> }) {
  try {
    const { lessonId } = await context.params;
    const parsedLessonId = parseResourceId(lessonId, "lessonId");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const provider = parseOptionalString(body.provider);
    const model = parseOptionalString(body.model);

    const content = await prisma.catalogLessonContent.findUnique({
      where: { lessonId: parsedLessonId },
      include: {
        audioAsset: {
          select: { publicUrl: true, path: true }
        }
      }
    });

    if (!content?.markdown?.trim()) {
      throw validationError("A licao ainda nao possui conteudo para gerar audio.");
    }

    if (content.audioAssetId && content.ttsStatus === "succeeded") {
      return Response.json(
        {
          status: "already_generated",
          lessonId: parsedLessonId,
          audioUrl: content.audioAsset?.publicUrl || content.audioAsset?.path || null
        },
        { status: 200 }
      );
    }

    const idempotencyKey = `catalog:tts:lesson:${parsedLessonId}`;

    try {
      const job = await prisma.generationJob.create({
        data: {
          targetType: "lesson",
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

      return Response.json({ job }, { status: 202 });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }

      const existing = await prisma.generationJob.findFirst({
        where: { idempotencyKey },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true }
      });

      if (!existing) throw error;
      return Response.json({ job: existing }, { status: 202 });
    }
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
