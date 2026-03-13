import { resolveAISelection } from "@/lib/ai/config";
import { generateStructuredLesson } from "@/lib/content-generation/generate-structured-lesson";
import { validateLesson } from "@/lib/content-generation/validate-lesson";
import type { AISelection } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";
import type { LearningRepositoryPort } from "@/modules/learning/application/ports/learning-repository.port";
import { LEARNING_ERROR_CODES } from "@/modules/learning/domain/errors/learning-error-codes";
import { isPhaseUnlockedById } from "@/modules/learning/domain/policies/phase-unlock.policy";
import { AppError } from "@/shared/kernel/app-error";

const CONTENT_DETAIL_LEVEL = "deep" as const;

function parseExpectedConcepts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

export class GenerateLessonContentUseCase {
  constructor(private readonly repository: LearningRepositoryPort) {}

  async execute(input: { nodeId: string; selection?: AISelection }): Promise<{ content: {
    id: string;
    lessonNodeId: string;
    contentJson: LessonContent;
    contentRaw: string | null;
    version: number;
    generatedAt: Date;
  } }> {
    const node = await this.repository.findLessonNodeForContent(input.nodeId);
    if (!node) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.LESSON_NODE_NOT_FOUND,
        statusCode: 404,
        message: "Subetapa nao encontrada."
      });
    }

    const unlocked = isPhaseUnlockedById({
      phases: node.step.phase.course.phases,
      currentPhaseId: node.step.phaseId
    });
    if (!unlocked) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.PHASE_LOCKED,
        statusCode: 400,
        message: "Fase bloqueada. Conclua a fase anterior primeiro."
      });
    }

    if (node.content?.contentJson) {
      return {
        content: {
          id: node.content.id,
          lessonNodeId: node.id,
          contentJson: node.content.contentJson as LessonContent,
          contentRaw: node.content.contentRaw,
          version: node.content.version,
          generatedAt: node.content.generatedAt
        }
      };
    }

    if (node.contentGenerationStatus === "running") {
      throw new AppError({
        code: LEARNING_ERROR_CODES.CONTENT_GENERATION_IN_PROGRESS,
        statusCode: 409,
        message: "Geracao de conteudo ja em andamento."
      });
    }

    const started = await this.repository.tryStartLessonContentGeneration(node.id);
    if (!started) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.CONTENT_GENERATION_IN_PROGRESS,
        statusCode: 409,
        message: "Geracao de conteudo ja em andamento."
      });
    }

    try {
      const expectedConcepts = parseExpectedConcepts(node.expectedConcepts);
      const ai = resolveAISelection(input.selection);

      const generated = await generateStructuredLesson({
        ai,
        depth: CONTENT_DETAIL_LEVEL,
        course: {
          title: node.step.phase.course.title
        },
        phase: {
          title: node.step.phase.title
        },
        step: {
          title: node.step.title
        },
        lessonNode: {
          title: node.title,
          objective: node.objective,
          expectedConcepts
        }
      });

      const lesson = validateLesson(generated.lesson);
      const content = await this.repository.upsertLessonContent({
        lessonNodeId: node.id,
        lesson,
        raw: generated.raw
      });
      await this.repository.markLessonContentGenerationSucceeded(node.id);

      return { content };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao gerar conteudo.";
      await this.repository.markLessonContentGenerationFailed(node.id, message);
      throw error;
    }
  }
}
