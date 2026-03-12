import type { CoursePlan, CourseScope } from "@/lib/types/course";

function minSteps(scope: CourseScope): number {
  if (scope === "small") return 2;
  if (scope === "large") return 3;
  return 2;
}

export function expandSteps(plan: CoursePlan): CoursePlan {
  const required = minSteps(plan.scope);

  return {
    ...plan,
    phases: plan.phases.map((phase) => {
      const steps = [...phase.steps].sort((a, b) => a.order - b.order).map((step, index) => ({
        ...step,
        substeps: Array.isArray(step.substeps) ? step.substeps : [],
        order: index + 1
      }));

      while (steps.length < required) {
        const order = steps.length + 1;
        steps.push({
          title: `Etapa ${phase.order}.${order}`,
          description: "Etapa complementar para fixacao do conteudo da fase.",
          objective: "Reforcar a aprendizagem com pratica guiada.",
          order,
          substeps: []
        });
      }

      return { ...phase, steps };
    })
  };
}
