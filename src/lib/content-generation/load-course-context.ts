import type { loadStepContext } from "@/lib/content-generation/load-step-context";

type StepLoaded = Awaited<ReturnType<typeof loadStepContext>>;

export function loadCourseContext(step: StepLoaded) {
  const course = step.phase.course;

  return {
    id: course.id,
    title: course.title,
    summary: course.summary,
    prompt: course.prompt,
    orderingMode: course.orderingMode,
    inferredOrderingMode: course.inferredOrderingMode,
    scope: course.scope,
    phasesCount: course.phases.length
  };
}
