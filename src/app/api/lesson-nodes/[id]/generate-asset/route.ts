import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const nodeId = parseResourceId(id, "id");

    const node = await prisma.catalogLessonNode.findUnique({ where: { id: nodeId } });
    if (!node) {
      return Response.json({ error: "Subetapa nao encontrada." }, { status: 404 });
    }

    const idempotencyKey = `cover:lesson_node:${nodeId}`;

    try {
      const created = await prisma.generationJob.create({
        data: {
          targetType: "lesson_node",
          targetId: nodeId,
          stage: "cover",
          status: "pending",
          provider: "openai",
          model: "gpt-image-2",
          maxAttempts: 5,
          priority: 0,
          idempotencyKey
        },
        select: { id: true }
      });
      return Response.json({ job: created }, { status: 202 });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }
      const existing = await prisma.generationJob.findFirst({
        where: { idempotencyKey },
        orderBy: { createdAt: "desc" },
        select: { id: true }
      });
      return Response.json({ job: existing }, { status: 202 });
    }
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
