import type { LearningRepositoryPort } from "@/modules/learning/application/ports/learning-repository.port";
import { LEARNING_ERROR_CODES } from "@/modules/learning/domain/errors/learning-error-codes";
import { isPhaseUnlockedById } from "@/modules/learning/domain/policies/phase-unlock.policy";
import { AppError } from "@/shared/kernel/app-error";

export class CompleteStepUseCase {
  constructor(private readonly repository: LearningRepositoryPort) {}

  async execute(stepId: string) {
    const step = await this.repository.findStepForCompletion(stepId);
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

    const allNodesHaveContent =
      step.lessonNodes.length > 0 && step.lessonNodes.every((node) => Boolean(node.content?.id));
    if (!allNodesHaveContent) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.STEP_CONTENT_INCOMPLETE,
        statusCode: 400,
        message: "Conclua o conteudo de todas as subetapas antes de finalizar a etapa."
      });
    }

    const updated = await this.repository.markStepCompleted(stepId);
    return { step: updated };
  }
}
