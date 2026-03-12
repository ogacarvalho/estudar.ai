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
