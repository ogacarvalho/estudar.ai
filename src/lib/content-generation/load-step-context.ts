import { prisma } from "@/lib/db/prisma";

export async function loadStepContext(stepId: string) {
  const step = await prisma.step.findUnique({
    where: { id: stepId },
    include: {
      content: true,
      phase: {
        include: {
          steps: { orderBy: { order: "asc" } },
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
  });

  if (!step) {
    throw new Error("Etapa nao encontrada.");
  }

  return step;
}
