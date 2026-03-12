import type { CoursePlan, LessonDepth } from "@/lib/types/course";

function targetSubstepsCount(stepOrder: number): number {
  if (stepOrder === 1) return 4;
  return 3;
}

function normalizeDepth(value: unknown, fallback: LessonDepth): LessonDepth {
  if (value === "light" || value === "normal" || value === "deep") return value;
  return fallback;
}

export function expandSubSteps(plan: CoursePlan): CoursePlan {
  return {
    ...plan,
    phases: plan.phases.map((phase) => ({
      ...phase,
      steps: phase.steps.map((step) => {
        const normalized = (Array.isArray(step.substeps) ? step.substeps : []).map((substep, index) => ({
          title: String(substep.title || "").trim() || `Subetapa ${phase.order}.${step.order}.${index + 1}`,
          objective:
            String(substep.objective || "").trim() || "Aplicar o conceito central desta subetapa.",
          depth: normalizeDepth(substep.depth, phase.estimatedDepth),
          expectedConcepts: Array.isArray(substep.expectedConcepts)
            ? substep.expectedConcepts.map((item) => String(item).trim()).filter(Boolean)
            : []
        }));

        const required = targetSubstepsCount(step.order);
        while (normalized.length < required) {
          const order = normalized.length + 1;
          normalized.push({
            title: `Subetapa ${phase.order}.${step.order}.${order}`,
            objective: "Compreender e praticar um conceito central da etapa.",
            depth: order === required ? "deep" : "normal",
            expectedConcepts: []
          });
        }

        return {
          ...step,
          substeps: normalized.slice(0, 6)
        };
      })
    }))
  };
}
