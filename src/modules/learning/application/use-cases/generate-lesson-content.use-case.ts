import { DEFAULT_IMAGE_GENERATION_CONFIG } from "@/lib/ai/image-config";
import { resolveAISelection } from "@/lib/ai/config";
import { generateStructuredLesson } from "@/lib/content-generation/generate-structured-lesson";
import { validateLesson } from "@/lib/content-generation/validate-lesson";
import type { AISelection } from "@/lib/types/course";
import type { LessonContent, LessonImageAsset, LessonImagePlan } from "@/lib/types/lesson";
import type { LessonAssetRepositoryPort } from "@/modules/learning/application/ports/lesson-asset-repository.port";
import type { LearningRepositoryPort } from "@/modules/learning/application/ports/learning-repository.port";
import { LEARNING_ERROR_CODES } from "@/modules/learning/domain/errors/learning-error-codes";
import { isPhaseUnlockedById } from "@/modules/learning/domain/policies/phase-unlock.policy";
import {
  EMPTY_LESSON_IMAGE_PLAN,
  normalizeLessonImagePlan
} from "@/modules/learning/domain/services/lesson-image-plan";
import { AppError } from "@/shared/kernel/app-error";

const CONTENT_DETAIL_LEVEL = "deep" as const;

function parseExpectedConcepts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function withImagePlanFallback(plan: LessonImagePlan, lesson: LessonContent): LessonImagePlan {
  if (!plan.shouldGenerate || plan.kind === "none") return plan;

  const fallbackPrompt = `Ilustracao educacional sobre ${lesson.title}. Objetivo: ${lesson.objective}.`;
  const fallbackAlt = `Imagem de apoio didatico sobre: ${lesson.title}.`;

  return {
    ...plan,
    prompt: plan.prompt.trim() || fallbackPrompt,
    altText: plan.altText.trim() || fallbackAlt
  };
}

function toImageAsset(
  input: {
    id: string;
    kind: "photo" | "illustration";
    url: string | null;
    altText: string;
    caption: string | null;
    width: number;
    height: number;
  } | null
): LessonImageAsset | null {
  if (!input?.url) return null;
  return {
    id: input.id,
    kind: input.kind,
    url: input.url,
    altText: input.altText,
    caption: input.caption,
    width: input.width,
    height: input.height
  };
}

export class GenerateLessonContentUseCase {
  constructor(
    private readonly repository: LearningRepositoryPort,
    private readonly lessonAssetRepository?: LessonAssetRepositoryPort
  ) {}

  async execute(input: { nodeId: string; selection?: AISelection }): Promise<{
    content: {
      id: string;
      lessonNodeId: string;
      contentJson: LessonContent;
      contentRaw: string | null;
      version: number;
      generatedAt: Date;
    };
    imagePlan: LessonImagePlan;
    imageAsset: LessonImageAsset | null;
  }> {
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
      const existingAsset = this.lessonAssetRepository
        ? await this.lessonAssetRepository.findLatestSucceededByLessonNodeId(node.id)
        : null;
      return {
        content: {
          id: node.content.id,
          lessonNodeId: node.id,
          contentJson: node.content.contentJson as LessonContent,
          contentRaw: node.content.contentRaw,
          version: node.content.version,
          generatedAt: node.content.generatedAt
        },
        imagePlan: EMPTY_LESSON_IMAGE_PLAN,
        imageAsset: toImageAsset(existingAsset)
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
      const imagePlan = withImagePlanFallback(normalizeLessonImagePlan(generated.imagePlan), lesson);
      const content = await this.repository.upsertLessonContent({
        lessonNodeId: node.id,
        lesson,
        raw: generated.raw
      });

      if (this.lessonAssetRepository && imagePlan.shouldGenerate && imagePlan.kind !== "none") {
        await this.lessonAssetRepository.upsertPendingFromPlan({
          lessonNodeId: node.id,
          plan: imagePlan,
          model: DEFAULT_IMAGE_GENERATION_CONFIG.model,
          quality: DEFAULT_IMAGE_GENERATION_CONFIG.quality,
          width: DEFAULT_IMAGE_GENERATION_CONFIG.width,
          height: DEFAULT_IMAGE_GENERATION_CONFIG.height
        });
      }

      await this.repository.markLessonContentGenerationSucceeded(node.id);

      const latestAsset = this.lessonAssetRepository
        ? await this.lessonAssetRepository.findLatestSucceededByLessonNodeId(node.id)
        : null;
      return { content, imagePlan, imageAsset: toImageAsset(latestAsset) };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao gerar conteudo.";
      await this.repository.markLessonContentGenerationFailed(node.id, message);
      throw error;
    }
  }
}
