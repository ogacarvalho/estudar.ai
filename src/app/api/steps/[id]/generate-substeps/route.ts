import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

function toNodeDto(node: {
  id: string;
  title: string;
  objective: string;
  sortOrder: number;
  depth: "light" | "normal" | "deep";
  expectedConcepts: unknown;
  content: { contentJson: unknown | null } | null;
}) {
  return {
    id: node.id,
    title: node.title,
    objective: node.objective,
    order: node.sortOrder,
    depth: node.depth,
    expectedConcepts: node.expectedConcepts,
    content: node.content
  };
}

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const stepId = parseResourceId(id, "id");

    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: stepId },
      include: {
        module: {
          include: {
            courseVersion: {
              include: {
                variant: true
              }
            }
          }
        },
        lessonNodes: {
          orderBy: { sortOrder: "asc" },
          include: { content: { select: { contentJson: true } } }
        }
      }
    });

    if (!lesson || lesson.status === "archived") {
      return Response.json({ error: "Etapa nao encontrada." }, { status: 404 });
    }

    if (lesson.lessonNodes.length > 0) {
      return Response.json({ lessonNodes: lesson.lessonNodes.map(toNodeDto) });
    }

    const model = lesson.module.courseVersion.variant.level === "basic" ? "gpt-4.1-mini" : "gpt-5";
    const idempotencyKey = `substeps:lesson:${stepId}`;

    try {
      const created = await prisma.generationJob.create({
        data: {
          targetType: "lesson",
          targetId: stepId,
          stage: "substeps",
          status: "pending",
          provider: "openai",
          model,
          maxAttempts: 5,
          priority: 1,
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
