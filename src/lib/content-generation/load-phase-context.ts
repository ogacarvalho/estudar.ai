import type { loadStepContext } from "@/lib/content-generation/load-step-context";

type StepLoaded = Awaited<ReturnType<typeof loadStepContext>>;

export function loadPhaseContext(step: StepLoaded) {
  const phase = step.phase;

  const previousPhase = phase.course.phases.find((item) => item.order === phase.order - 1) || null;
  const nextPhase = phase.course.phases.find((item) => item.order === phase.order + 1) || null;

  return {
    id: phase.id,
    title: phase.title,
    description: phase.description,
    objective: phase.objective,
    order: phase.order,
    estimatedDepth: phase.estimatedDepth,
    previousPhaseTitle: previousPhase?.title || null,
    nextPhaseTitle: nextPhase?.title || null,
    stepsCount: phase.steps.length
  };
}
