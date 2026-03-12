import type { CoursePlan } from "@/lib/types/course";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeDepth(value: unknown): "light" | "normal" | "deep" {
  if (value === "light" || value === "normal" || value === "deep") return value;
  return "normal";
}

export function validateCoursePlan(plan: CoursePlan): CoursePlan {
  if (!plan.title?.trim()) throw new Error("Plano invalido: titulo ausente.");
  if (!plan.summary?.trim()) throw new Error("Plano invalido: resumo ausente.");
  if (!Array.isArray(plan.phases) || plan.phases.length < 3) {
    throw new Error("Plano invalido: minimo de 3 fases.");
  }

  const phaseTitles = new Set<string>();

  plan.phases.forEach((phase, phaseIndex) => {
    if (!phase.title?.trim() || !phase.description?.trim() || !phase.objective?.trim()) {
      throw new Error(`Plano invalido: fase ${phaseIndex + 1} incompleta.`);
    }

    const phaseKey = normalize(phase.title);
    if (phaseTitles.has(phaseKey)) {
      throw new Error(`Plano invalido: fase duplicada (${phase.title}).`);
    }
    phaseTitles.add(phaseKey);

    if (!Array.isArray(phase.steps) || phase.steps.length < 2) {
      throw new Error(`Plano invalido: fase ${phaseIndex + 1} sem etapas suficientes.`);
    }

    const stepTitles = new Set<string>();
    phase.steps.forEach((step, stepIndex) => {
      if (!step.title?.trim() || !step.description?.trim() || !step.objective?.trim()) {
        throw new Error(`Plano invalido: etapa ${stepIndex + 1} da fase ${phaseIndex + 1} incompleta.`);
      }

      const stepKey = normalize(step.title);
      if (stepTitles.has(stepKey)) {
        throw new Error(`Plano invalido: etapa duplicada na fase ${phaseIndex + 1}.`);
      }
      stepTitles.add(stepKey);

      if (!Array.isArray(step.substeps) || step.substeps.length < 3) {
        throw new Error(`Plano invalido: etapa ${stepIndex + 1} da fase ${phaseIndex + 1} sem subetapas suficientes.`);
      }

      const substepTitles = new Set<string>();
      step.substeps.forEach((substep, subIndex) => {
        if (!substep.title?.trim() || !substep.objective?.trim()) {
          throw new Error(
            `Plano invalido: subetapa ${subIndex + 1} da etapa ${stepIndex + 1} da fase ${phaseIndex + 1} incompleta.`
          );
        }

        const substepKey = normalize(substep.title);
        if (substepTitles.has(substepKey)) {
          throw new Error(
            `Plano invalido: subetapa duplicada na etapa ${stepIndex + 1} da fase ${phaseIndex + 1}.`
          );
        }
        substepTitles.add(substepKey);
      });
    });
  });

  return {
    ...plan,
    title: plan.title.trim(),
    summary: plan.summary.trim(),
    phases: plan.phases
      .sort((a, b) => a.order - b.order)
      .map((phase, index) => ({
        ...phase,
        title: phase.title.trim(),
        description: phase.description.trim(),
        objective: phase.objective.trim(),
        order: index + 1,
        steps: phase.steps
          .sort((a, b) => a.order - b.order)
          .map((step, stepIndex) => ({
            ...step,
            title: step.title.trim(),
            description: step.description.trim(),
            objective: step.objective.trim(),
            order: stepIndex + 1,
            substeps: step.substeps.slice(0, 6).map((substep) => ({
              title: substep.title.trim(),
              objective: substep.objective.trim(),
              depth: normalizeDepth(substep.depth),
              expectedConcepts: Array.isArray(substep.expectedConcepts)
                ? substep.expectedConcepts.map((item) => String(item).trim()).filter(Boolean)
                : []
            }))
          }))
      }))
  };
}
