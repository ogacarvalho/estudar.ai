import { describe, expect, it } from "vitest";
import { CompleteStepUseCase } from "@/modules/learning/application/use-cases/complete-step.use-case";
import type { LearningRepositoryPort } from "@/modules/learning/application/ports/learning-repository.port";
import { AppError } from "@/shared/kernel/app-error";

function makeRepository(
  overrides?: Partial<LearningRepositoryPort>
): LearningRepositoryPort {
  return {
    findStepForSubsteps: async () => null,
    upsertLessonNodes: async () => {},
    listLessonNodesByStepId: async () => [],
    tryStartSubstepsGeneration: async () => true,
    markSubstepsGenerationSucceeded: async () => {},
    markSubstepsGenerationFailed: async () => {},
    findLessonNodeForContent: async () => null,
    upsertLessonContent: async () => {
      throw new Error("not implemented");
    },
    tryStartLessonContentGeneration: async () => true,
    markLessonContentGenerationSucceeded: async () => {},
    markLessonContentGenerationFailed: async () => {},
    findStepForCompletion: async () => null,
    markStepCompleted: async () => ({
      id: "step-1",
      phaseId: "phase-1",
      title: "Etapa",
      description: "Descricao",
      objective: "Objetivo",
      order: 1,
      isCompleted: true
    }),
    ...overrides
  };
}

describe("CompleteStepUseCase", () => {
  it("retorna erro quando etapa nao existe", async () => {
    const useCase = new CompleteStepUseCase(makeRepository());
    const promise = useCase.execute("missing");
    await expect(promise).rejects.toBeInstanceOf(AppError);
    await expect(promise).rejects.toMatchObject({ code: "STEP_NOT_FOUND" });
  });

  it("retorna erro quando faltam conteudos nas subetapas", async () => {
    const useCase = new CompleteStepUseCase(
      makeRepository({
        findStepForCompletion: async () => ({
          id: "step-1",
          phaseId: "phase-1",
          isCompleted: false,
          lessonNodes: [{ id: "n1", content: null }],
          phase: {
            id: "phase-1",
            course: {
              id: "course-1",
              phases: [
                { id: "phase-1", order: 1, steps: [{ isCompleted: false }] }
              ]
            }
          }
        })
      })
    );

    const promise = useCase.execute("step-1");
    await expect(promise).rejects.toBeInstanceOf(AppError);
    await expect(promise).rejects.toMatchObject({ code: "STEP_CONTENT_INCOMPLETE" });
  });

  it("conclui etapa quando desbloqueada e com conteudo completo", async () => {
    const useCase = new CompleteStepUseCase(
      makeRepository({
        findStepForCompletion: async () => ({
          id: "step-1",
          phaseId: "phase-1",
          isCompleted: false,
          lessonNodes: [{ id: "n1", content: { id: "c1" } }],
          phase: {
            id: "phase-1",
            course: {
              id: "course-1",
              phases: [
                { id: "phase-1", order: 1, steps: [{ isCompleted: false }] }
              ]
            }
          }
        })
      })
    );

    const result = await useCase.execute("step-1");
    expect(result.step.isCompleted).toBe(true);
  });
});

