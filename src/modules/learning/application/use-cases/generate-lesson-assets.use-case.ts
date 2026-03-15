import { DEFAULT_IMAGE_GENERATION_CONFIG } from "@/lib/ai/image-config";
import type { LessonImageAsset } from "@/lib/types/lesson";
import type { AssetStoragePort } from "@/modules/learning/application/ports/asset-storage.port";
import type { ImageGenerationPort } from "@/modules/learning/application/ports/image-generation.port";
import type { LessonAssetRepositoryPort } from "@/modules/learning/application/ports/lesson-asset-repository.port";
import { IMAGE_ASSET_SKIP_REASONS } from "@/modules/learning/domain/constants/image-asset.constants";
import { LEARNING_ERROR_CODES } from "@/modules/learning/domain/errors/learning-error-codes";
import { decideImageGeneration } from "@/modules/learning/domain/policies/image-generation.policy";
import { resolveAssetStorageProvider } from "@/modules/learning/infrastructure/storage/storage-provider";
import { AppError } from "@/shared/kernel/app-error";

type Input = {
  lessonNodeId: string;
  assetId?: string;
};

function resolveProviderQuality(_quality: string): "low" {
  return "low";
}

export class GenerateLessonAssetsUseCase {
  constructor(
    private readonly repository: LessonAssetRepositoryPort,
    private readonly imageProvider: ImageGenerationPort,
    private readonly storage: AssetStoragePort
  ) {}

  async execute(input: Input): Promise<{ asset: LessonImageAsset | null; skipped?: string }> {
    const node = await this.repository.findLessonNodeForAssetGeneration(input.lessonNodeId);
    if (!node) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.LESSON_NODE_NOT_FOUND,
        statusCode: 404,
        message: "Subetapa nao encontrada."
      });
    }

    const candidate = input.assetId
      ? await this.repository.findById(input.assetId)
      : await this.repository.findNextPendingOrFailedByLessonNodeId(input.lessonNodeId);

    if (!candidate || candidate.lessonNodeId !== input.lessonNodeId) {
      return { asset: null, skipped: IMAGE_ASSET_SKIP_REASONS.NO_PENDING_ASSET };
    }

    if (candidate.status === "succeeded" && candidate.url) {
      return {
        asset: {
          id: candidate.id,
          kind: candidate.kind,
          url: candidate.url,
          altText: candidate.altText,
          caption: candidate.caption,
          width: candidate.width,
          height: candidate.height
        }
      };
    }

    const decision = decideImageGeneration({
      plan: {
        shouldGenerate: true,
        kind: candidate.kind
      },
      allowPhoto: DEFAULT_IMAGE_GENERATION_CONFIG.allowPhoto
    });

    if (!decision.shouldGenerate) {
      await this.repository.markFailed(candidate.id, `Policy bloqueou geracao: ${decision.reason}`);
      return { asset: null, skipped: decision.reason };
    }

    const started = await this.repository.tryStartProcessing(candidate.id);
    if (!started) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.LESSON_ASSET_GENERATION_IN_PROGRESS,
        statusCode: 409,
        message: "Geracao de asset de aula ja em andamento."
      });
    }

    try {
      const generated = await this.imageProvider.generateImage({
        prompt: candidate.prompt,
        kind: decision.kind,
        model: candidate.model,
        quality: resolveProviderQuality(candidate.quality),
        width: candidate.width,
        height: candidate.height
      });

      const uploaded = await this.storage.uploadImage({
        keyHint: `${node.id}-${candidate.promptHash.slice(0, 12)}`,
        bytes: generated.bytes,
        mimeType: generated.mimeType
      });

      const persisted = await this.repository.markSucceeded({
        assetId: candidate.id,
        storageKey: uploaded.storageKey,
        url: uploaded.url,
        storageProvider: resolveAssetStorageProvider(),
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        checksum: uploaded.checksum
      });

      return {
        asset: {
          id: persisted.id,
          kind: persisted.kind,
          url: String(persisted.url || ""),
          altText: persisted.altText,
          caption: persisted.caption,
          width: persisted.width,
          height: persisted.height
        }
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao gerar imagem.";
      await this.repository.markFailed(candidate.id, message);
      return { asset: null, skipped: IMAGE_ASSET_SKIP_REASONS.PROVIDER_OR_STORAGE_FAILURE };
    }
  }
}
