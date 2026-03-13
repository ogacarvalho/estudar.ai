export type ProgressPhaseInput = {
  order: number;
  steps: Array<{ isCompleted: boolean }>;
};

export type CourseProgress = {
  totalSteps: number;
  completedSteps: number;
  percent: number;
};

export function calculateProgress(phases: Array<{ steps: Array<{ isCompleted: boolean }> }>): CourseProgress {
  const totalSteps = phases.reduce((sum, phase) => sum + phase.steps.length, 0);
  const completedSteps = phases.reduce(
    (sum, phase) => sum + phase.steps.filter((step) => step.isCompleted).length,
    0
  );

  const percent = totalSteps === 0 ? 0 : Math.round((completedSteps / totalSteps) * 100);
  return { totalSteps, completedSteps, percent };
}

export function getUnlockedPhaseOrder(phases: ProgressPhaseInput[]): number {
  if (phases.length === 0) {
    return 0;
  }

  const ordered = [...phases].sort((a, b) => a.order - b.order);
  let unlocked = 1;

  for (let i = 1; i < ordered.length; i += 1) {
    const previous = ordered[i - 1];
    if (previous.steps.length > 0 && previous.steps.every((step) => step.isCompleted)) {
      unlocked = i + 1;
      continue;
    }
    break;
  }

  return unlocked;
}

