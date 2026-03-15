import { describe, expect, it } from "vitest";
import { GenerateLessonAssetsUseCase } from "@/modules/learning/application/use-cases/generate-lesson-assets.use-case";
import type { AssetStoragePort } from "@/modules/learning/application/ports/asset-storage.port";
import type { ImageGenerationPort } from "@/modules/learning/application/ports/image-generation.port";
import type {
  LessonAssetRecord,
  LessonAssetRepositoryPort,
  LessonNodeForAssetGeneration
} from "@/modules/learning/application/ports/lesson-asset-repository.port";
import { IMAGE_ASSET_SKIP_REASONS } from "@/modules/learning/domain/constants/image-asset.constants";
import { AppError } from "@/shared/kernel/app-error";

function makeNode(): LessonNodeForAssetGeneration {
  return {
    id: "node-1"
  };
}

function makeAsset(status: "pending" | "processing" | "succeeded" | "failed"): LessonAssetRecord {
  return {
    id: "asset-1",
    lessonNodeId: "node-1",
    status,
    kind: "illustration",
    prompt: "ilustracao de fluxo de rede",
    promptHash: "hash-1",
    model: "gpt-image-1-mini",
    quality: "low",
    width: 768,
    height: 768,
    altText: "Diagrama de fluxo de rede",
    caption: null,
    storageKey: status === "succeeded" ? "generated-assets/x.png" : null,
    url: status === "succeeded" ? "/generated-assets/x.png" : null,
    error: null,
    generatedAt: status === "succeeded" ? new Date() : null,
    createdAt: new Date(),
    updatedAt: new Date()
  };
}

function makeRepository(overrides?: Partial<LessonAssetRepositoryPort>): LessonAssetRepositoryPort {
  return {
    upsertPendingFromPlan: async () => null,
    findLatestSucceededByLessonNodeId: async () => null,
    findNextPendingOrFailedByLessonNodeId: async () => null,
    findById: async () => null,
    findLessonNodeForAssetGeneration: async () => makeNode(),
    countQueuedOrGeneratedByLessonNodeId: async () => 0,
    countQueuedOrGeneratedByCourseId: async () => 0,
    tryStartProcessing: async () => true,
    markSucceeded: async () => makeAsset("succeeded"),
    markFailed: async () => {},
    ...overrides
  };
}

describe("GenerateLessonAssetsUseCase", () => {
  it("retorna asset existente sem chamar provider (idempotencia)", async () => {
    let providerCalls = 0;
    const repository = makeRepository({
      findById: async () => makeAsset("succeeded")
    });
    const provider: ImageGenerationPort = {
      generateImage: async () => {
        providerCalls += 1;
        return { bytes: new Uint8Array(), mimeType: "image/png" };
      }
    };
    const storage: AssetStoragePort = {
      uploadImage: async () => ({
        storageKey: "k",
        url: "/u",
        mimeType: "image/png",
        sizeBytes: 123,
        checksum: "abc"
      })
    };

    const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);
    const result = await useCase.execute({ lessonNodeId: "node-1", assetId: "asset-1" });

    expect(result.asset?.url).toBe("/generated-assets/x.png");
    expect(providerCalls).toBe(0);
  });

  it("marca failed e retorna fallback quando provider falha", async () => {
    let failedCalled = false;
    const repository = makeRepository({
      findNextPendingOrFailedByLessonNodeId: async () => makeAsset("pending"),
      markFailed: async () => {
        failedCalled = true;
      }
    });
    const provider: ImageGenerationPort = {
      generateImage: async () => {
        throw new Error("boom");
      }
    };
    const storage: AssetStoragePort = {
      uploadImage: async () => ({
        storageKey: "k",
        url: "/u",
        mimeType: "image/png",
        sizeBytes: 123,
        checksum: "abc"
      })
    };

    const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);
    const result = await useCase.execute({ lessonNodeId: "node-1" });

    expect(result.asset).toBeNull();
    expect(result.skipped).toBe(IMAGE_ASSET_SKIP_REASONS.PROVIDER_OR_STORAGE_FAILURE);
    expect(failedCalled).toBe(true);
  });

  it("retorna erro quando lesson node nao existe", async () => {
    const repository = makeRepository({
      findLessonNodeForAssetGeneration: async () => null
    });
    const provider: ImageGenerationPort = {
      generateImage: async () => ({ bytes: new Uint8Array([1]), mimeType: "image/png" })
    };
    const storage: AssetStoragePort = {
      uploadImage: async () => ({
        storageKey: "k",
        url: "/u",
        mimeType: "image/png",
        sizeBytes: 123,
        checksum: "abc"
      })
    };

    const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);
    const promise = useCase.execute({ lessonNodeId: "missing" });
    await expect(promise).rejects.toBeInstanceOf(AppError);
    await expect(promise).rejects.toMatchObject({ code: "LESSON_NODE_NOT_FOUND" });
  });
});
