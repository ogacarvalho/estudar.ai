import { prisma } from "@/lib/db/prisma";

export async function isPhaseUnlocked(phaseId: string): Promise<boolean> {
  const phase = await prisma.phase.findUnique({
    where: { id: phaseId },
    include: {
      course: {
        include: {
          phases: {
            orderBy: { order: "asc" },
            include: {
              steps: true
            }
          }
        }
      }
    }
  });

  if (!phase) {
    return false;
  }

  const phases = phase.course.phases;
  const currentIndex = phases.findIndex((item) => item.id === phase.id);
  if (currentIndex <= 0) {
    return true;
  }

  const previousPhase = phases[currentIndex - 1];
  if (!previousPhase || previousPhase.steps.length === 0) {
    return true;
  }

  return previousPhase.steps.every((step) => step.isCompleted);
}
