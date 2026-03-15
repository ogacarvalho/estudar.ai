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

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const stepId = parseResourceId(id, "id");

    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: stepId },
      include: {
        lessonNodes: {
          orderBy: { sortOrder: "asc" },
          include: { content: { select: { contentJson: true } } }
        }
      }
    });

    if (!lesson || lesson.status === "archived") {
      return Response.json({ error: "Etapa nao encontrada." }, { status: 404 });
    }

    return Response.json({ lessonNodes: lesson.lessonNodes.map(toNodeDto) });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
