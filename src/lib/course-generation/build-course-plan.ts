import { getAIProvider } from "@/lib/ai/provider";
import type { AISelection, CoursePlan, CourseScope, OrderingMode } from "@/lib/types/course";

function scopeRange(scope: CourseScope): { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number } {
  if (scope === "small") return { minPhases: 3, maxPhases: 5, minSteps: 2, maxSteps: 4 };
  if (scope === "large") return { minPhases: 8, maxPhases: 14, minSteps: 3, maxSteps: 5 };
  return { minPhases: 5, maxPhases: 8, minSteps: 2, maxSteps: 4 };
}

export async function buildCoursePlan(input: {
  prompt: string;
  orderingMode: OrderingMode;
  scope: CourseScope;
  ai?: AISelection;
}): Promise<CoursePlan> {
  const provider = await getAIProvider(input.ai);
  const range = scopeRange(input.scope);

  return provider.generateCoursePlan({
    prompt: input.prompt,
    orderingMode: input.orderingMode,
    scope: input.scope,
    target: range
  });
}

export async function enrichCoursePlanWithSubsteps(
  plan: CoursePlan,
  ai?: AISelection
): Promise<CoursePlan> {
  const provider = await getAIProvider(ai);
  const phases = [...plan.phases].sort((a, b) => a.order - b.order);

  const enrichedPhases: CoursePlan["phases"] = [];

  for (const phase of phases) {
    const steps = [...phase.steps].sort((a, b) => a.order - b.order);
    const enrichedSteps: typeof phase.steps = [];

    for (const step of steps) {
      console.log(
        `[ROADMAP_SUBSTEPS][STEP_START] Fase ${phase.order} Etapa ${step.order}: ${step.title}`
      );
      const substeps = await provider.generateStepSubsteps({
        courseTitle: plan.title,
        courseSummary: plan.summary,
        orderingMode: plan.orderingMode,
        scope: plan.scope,
        phaseTitle: phase.title,
        phaseDescription: phase.description,
        phaseObjective: phase.objective,
        stepTitle: step.title,
        stepDescription: step.description,
        stepObjective: step.objective
      });

      enrichedSteps.push({
        ...step,
        substeps
      });
      console.log(
        `[ROADMAP_SUBSTEPS][STEP_DONE] Fase ${phase.order} Etapa ${step.order}: ${substeps.length} substeps`
      );
    }

    enrichedPhases.push({
      ...phase,
      steps: enrichedSteps
    });
  }

  return {
    ...plan,
    phases: enrichedPhases
  };
}
