import type { CourseProgress } from "@/lib/types/course";

export function calculateProgress(phases: Array<{ steps: Array<{ isCompleted: boolean }> }>): CourseProgress {
  const totalSteps = phases.reduce((sum, phase) => sum + phase.steps.length, 0);
  const completedSteps = phases.reduce(
    (sum, phase) => sum + phase.steps.filter((step) => step.isCompleted).length,
    0
  );

  const percent = totalSteps === 0 ? 0 : Math.round((completedSteps / totalSteps) * 100);
  return { totalSteps, completedSteps, percent };
}

export function getUnlockedPhaseOrder(phases: Array<{ order: number; steps: Array<{ isCompleted: boolean }> }>): number {
  if (phases.length === 0) {
    return 0;
  }

  let unlocked = 1;

  for (let i = 1; i < phases.length; i += 1) {
    const previous = phases[i - 1];
    if (previous.steps.length > 0 && previous.steps.every((step) => step.isCompleted)) {
      unlocked = i + 1;
      continue;
    }
    break;
  }

  return unlocked;
}
