import type { CoursePlan, CourseScope, LessonDepth } from "@/lib/types/course";

function targetMinPhases(scope: CourseScope): number {
  if (scope === "small") return 3;
  if (scope === "large") return 8;
  return 5;
}

function depthByOrder(index: number, total: number): LessonDepth {
  if (index === 0) return "light";
  if (index >= total - 2) return "deep";
  return "normal";
}

export function expandPhases(plan: CoursePlan): CoursePlan {
  const normalized = plan.phases
    .sort((a, b) => a.order - b.order)
    .map((phase, i, arr) => ({
      ...phase,
      order: i + 1,
      estimatedDepth: phase.estimatedDepth || depthByOrder(i, arr.length)
    }));

  const minPhases = targetMinPhases(plan.scope);
  if (normalized.length >= minPhases) {
    return { ...plan, phases: normalized };
  }

  const generated = [...normalized];
  while (generated.length < minPhases) {
    const order = generated.length + 1;
    generated.push({
      title: `Fase ${order}: Consolidacao ${order}`,
      description: "Fase complementar para reforcar aprendizado e aumentar consistencia.",
      objective: "Consolidar aprendizagem com aplicacao incremental.",
      order,
      estimatedDepth: depthByOrder(order - 1, minPhases),
      steps: []
    });
  }

  return { ...plan, phases: generated };
}
