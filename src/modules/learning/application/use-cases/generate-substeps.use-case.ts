import { getAIProvider } from "@/lib/ai/provider";
import { resolveSubstepsModel } from "@/lib/ai/model-routing";
import type { LessonDepth } from "@/lib/types/course";
import type { LearningRepositoryPort } from "@/modules/learning/application/ports/learning-repository.port";
import { LEARNING_ERROR_CODES } from "@/modules/learning/domain/errors/learning-error-codes";
import { isPhaseUnlockedById } from "@/modules/learning/domain/policies/phase-unlock.policy";
import { AppError } from "@/shared/kernel/app-error";

type GeneratedSubstep = {
  title: string;
  objective: string;
  depth: LessonDepth;
  expectedConcepts: string[];
};

function normalizeDepth(value: unknown, fallback: LessonDepth): LessonDepth {
  if (value === "light" || value === "normal" || value === "deep") return value;
  return fallback;
}

function normalizeSubsteps(input: {
  phaseOrder: number;
  stepOrder: number;
  fallbackDepth: LessonDepth;
  raw: Array<{ title: string; objective: string; depth: LessonDepth; expectedConcepts?: string[] }>;
}): GeneratedSubstep[] {
  const normalized = (Array.isArray(input.raw) ? input.raw : []).map((item, index) => ({
    title: String(item.title || "").trim() || `Subetapa ${input.phaseOrder}.${input.stepOrder}.${index + 1}`,
    objective: String(item.objective || "").trim() || "Aplicar o conceito central desta subetapa.",
    depth: normalizeDepth(item.depth, input.fallbackDepth),
    expectedConcepts: Array.isArray(item.expectedConcepts)
      ? item.expectedConcepts.map((concept) => String(concept).trim()).filter(Boolean)
      : []
  }));

  while (normalized.length < 3) {
    const order = normalized.length + 1;
    normalized.push({
      title: `Subetapa ${input.phaseOrder}.${input.stepOrder}.${order}`,
      objective: "Compreender e praticar um conceito central da etapa.",
      depth: order === 3 ? "deep" : "normal",
      expectedConcepts: []
    });
  }

  return normalized.slice(0, 6);
}

export class GenerateSubstepsUseCase {
  constructor(private readonly repository: LearningRepositoryPort) {}

  async execute(stepId: string): Promise<{ lessonNodes: Awaited<ReturnType<LearningRepositoryPort["listLessonNodesByStepId"]>> }> {
    const step = await this.repository.findStepForSubsteps(stepId);
    if (!step) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.STEP_NOT_FOUND,
        statusCode: 404,
        message: "Etapa nao encontrada."
      });
    }

    const unlocked = isPhaseUnlockedById({
      phases: step.phase.course.phases,
      currentPhaseId: step.phaseId
    });

    if (!unlocked) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.PHASE_LOCKED,
        statusCode: 400,
        message: "Fase bloqueada. Conclua a fase anterior primeiro."
      });
    }

    if (step.lessonNodes.length > 0) {
      return { lessonNodes: step.lessonNodes };
    }

    if (step.substepsGenerationStatus === "running") {
      throw new AppError({
        code: LEARNING_ERROR_CODES.SUBSTEPS_GENERATION_IN_PROGRESS,
        statusCode: 409,
        message: "Geracao de subetapas ja em andamento."
      });
    }

    const started = await this.repository.tryStartSubstepsGeneration(step.id);
    if (!started) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.SUBSTEPS_GENERATION_IN_PROGRESS,
        statusCode: 409,
        message: "Geracao de subetapas ja em andamento."
      });
    }

    try {
      const provider = await getAIProvider({
        provider: "openai",
        model: resolveSubstepsModel(step.phase.course.scope)
      });
      const generated = await provider.generateStepSubsteps({
        courseTitle: step.phase.course.title,
        courseSummary: step.phase.course.summary,
        orderingMode: step.phase.course.orderingMode,
        scope: step.phase.course.scope,
        phaseTitle: step.phase.title,
        phaseDescription: step.phase.description,
        phaseObjective: step.phase.objective,
        stepTitle: step.title,
        stepDescription: step.description,
        stepObjective: step.objective
      });

      const nodes = normalizeSubsteps({
        phaseOrder: step.phase.order,
        stepOrder: step.order,
        fallbackDepth: step.phase.estimatedDepth,
        raw: generated
      }).map((node, index) => ({
        ...node,
        order: index + 1
      }));

      await this.repository.upsertLessonNodes(step.id, nodes);
      await this.repository.markSubstepsGenerationSucceeded(step.id);
      const lessonNodes = await this.repository.listLessonNodesByStepId(step.id);
      return { lessonNodes };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao gerar subetapas.";
      await this.repository.markSubstepsGenerationFailed(step.id, message);
      throw error;
    }
  }
}
