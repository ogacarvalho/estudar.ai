import { prisma } from "@/lib/db/prisma";

export async function loadLessonNodeContext(nodeId: string) {
  const lessonNode = await prisma.lessonNode.findUnique({
    where: { id: nodeId },
    include: {
      content: true,
      step: {
        include: {
          lessonNodes: { orderBy: { order: "asc" } },
          phase: {
            include: {
              steps: {
                orderBy: { order: "asc" },
                include: {
                  lessonNodes: { orderBy: { order: "asc" } }
                }
              },
              course: {
                include: {
                  phases: {
                    orderBy: { order: "asc" },
                    include: { steps: { orderBy: { order: "asc" } } }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!lessonNode) {
    throw new Error("Subetapa nao encontrada.");
  }

  return lessonNode;
}
