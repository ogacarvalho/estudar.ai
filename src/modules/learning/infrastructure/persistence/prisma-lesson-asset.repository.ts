import { createHash } from "node:crypto";
import type { LessonImageKind } from "@/lib/types/lesson";
import type {
  LessonAssetRecord,
  LessonAssetRepositoryPort,
  LessonNodeForAssetGeneration,
  PersistableImagePlan,
  UnifiedStorageProvider
} from "@/modules/learning/application/ports/lesson-asset-repository.port";
import { IMAGE_ASSET_STATUSES_COUNTED_FOR_LIMIT } from "@/modules/learning/domain/constants/image-asset.constants";
import { prisma } from "@/shared/infra/prisma/client";

function hashPrompt(input: {
  lessonNodeId: string;
  prompt: string;
  kind: LessonImageKind;
  model: string;
  quality: string;
  width: number;
  height: number;
}): string {
  const payload = [
    input.lessonNodeId,
    input.kind,
    input.model,
    input.quality,
    String(input.width),
    String(input.height),
    input.prompt.trim()
  ].join("::");
  return createHash("sha256").update(payload).digest("hex");
}

function toRecord(asset: {
  id: string;
  lessonNodeId: string;
  status: "pending" | "processing" | "succeeded" | "failed";
  kind: "photo" | "illustration";
  prompt: string;
  promptHash: string;
  model: string;
  quality: string;
  width: number;
  height: number;
  altText: string;
  caption: string | null;
  storageKey: string | null;
  url: string | null;
  error: string | null;
  generatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  unifiedAsset?: { publicUrl: string | null } | null;
}): LessonAssetRecord {
  if (asset.unifiedAsset?.publicUrl) {
    return {
      ...asset,
      url: asset.unifiedAsset.publicUrl
    };
  }

  return asset;
}

async function resolveUnifiedAssetUrl(storageKey: string | null): Promise<string | null> {
  if (!storageKey) return null;
  const unified = await prisma.asset.findFirst({
    where: {
      path: storageKey,
      status: "succeeded",
      publicUrl: { not: null }
    },
    orderBy: { updatedAt: "desc" },
    select: { publicUrl: true }
  });
  return unified?.publicUrl ?? null;
}

export class PrismaLessonAssetRepository implements LessonAssetRepositoryPort {
  async upsertPendingFromPlan(input: {
    lessonNodeId: string;
    plan: PersistableImagePlan;
    model: string;
    quality: string;
    width: number;
    height: number;
  }): Promise<LessonAssetRecord | null> {
    if (!input.plan.shouldGenerate || input.plan.kind === "none") {
      return null;
    }

    const normalizedPrompt = input.plan.prompt.trim();
    const normalizedAlt = input.plan.altText.trim();

    const kind = (input.plan.kind === "photo" || input.plan.kind === "illustration"
      ? input.plan.kind
      : "illustration") as "photo" | "illustration";

    const promptHash = hashPrompt({
      lessonNodeId: input.lessonNodeId,
      kind,
      prompt: normalizedPrompt,
      model: input.model,
      quality: input.quality,
      width: input.width,
      height: input.height
    });

    const created = await prisma.lessonAsset.upsert({
      where: {
        lessonNodeId_promptHash_model_quality_width_height: {
          lessonNodeId: input.lessonNodeId,
          promptHash,
          model: input.model,
          quality: input.quality,
          width: input.width,
          height: input.height
        }
      },
      create: {
        lessonNodeId: input.lessonNodeId,
        type: "image",
        status: "pending",
        kind,
        prompt: normalizedPrompt,
        promptHash,
        model: input.model,
        quality: input.quality,
        width: input.width,
        height: input.height,
        altText: normalizedAlt,
        caption: input.plan.caption?.trim() || null
      },
      update: {
        status: "pending",
        error: null,
        altText: normalizedAlt,
        caption: input.plan.caption?.trim() || null
      }
    });

    return toRecord(created);
  }

  async findLatestSucceededByLessonNodeId(lessonNodeId: string): Promise<LessonAssetRecord | null> {
    const found = await prisma.lessonAsset.findFirst({
      where: { lessonNodeId, status: "succeeded", type: "image" },
      orderBy: { updatedAt: "desc" },
      include: {
        unifiedAsset: {
          select: { publicUrl: true }
        }
      }
    });

    if (!found) return null;

    if (found.unifiedAsset?.publicUrl) {
      return toRecord(found);
    }

    const unifiedUrl = await resolveUnifiedAssetUrl(found.storageKey);
    if (!unifiedUrl && !found.url) return null;
    if (!unifiedUrl) return toRecord(found);

    return toRecord({
      ...found,
      unifiedAsset: { publicUrl: unifiedUrl }
    });
  }

  async findNextPendingOrFailedByLessonNodeId(lessonNodeId: string): Promise<LessonAssetRecord | null> {
    const found = await prisma.lessonAsset.findFirst({
      where: {
        lessonNodeId,
        type: "image",
        status: { in: ["pending", "failed"] }
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });

    return found ? toRecord(found) : null;
  }

  async findById(assetId: string): Promise<LessonAssetRecord | null> {
    const found = await prisma.lessonAsset.findUnique({ where: { id: assetId } });
    return found ? toRecord(found) : null;
  }

  async findLessonNodeForAssetGeneration(lessonNodeId: string): Promise<LessonNodeForAssetGeneration | null> {
    const node = await prisma.lessonNode.findUnique({
      where: { id: lessonNodeId },
      select: { id: true }
    });

    if (!node) return null;

    return { id: node.id };
  }

  async countQueuedOrGeneratedByLessonNodeId(lessonNodeId: string): Promise<number> {
    return prisma.lessonAsset.count({
      where: {
        lessonNodeId,
        type: "image",
        status: { in: [...IMAGE_ASSET_STATUSES_COUNTED_FOR_LIMIT] }
      }
    });
  }

  async countQueuedOrGeneratedByCourseId(courseId: string): Promise<number> {
    return prisma.lessonAsset.count({
      where: {
        type: "image",
        status: { in: [...IMAGE_ASSET_STATUSES_COUNTED_FOR_LIMIT] },
        lessonNode: {
          step: {
            phase: {
              courseId
            }
          }
        }
      }
    });
  }

  async tryStartProcessing(assetId: string): Promise<boolean> {
    const updated = await prisma.lessonAsset.updateMany({
      where: {
        id: assetId,
        status: { in: ["pending", "failed"] }
      },
      data: {
        status: "processing",
        error: null
      }
    });
    return updated.count > 0;
  }

  async markSucceeded(input: {
    assetId: string;
    storageKey: string;
    url: string;
    storageProvider: UnifiedStorageProvider;
    mimeType: string;
    sizeBytes: number;
    checksum: string;
  }): Promise<LessonAssetRecord> {
    const updated = await prisma.$transaction(async (tx) => {
      const unified = await tx.asset.upsert({
        where: {
          storageProvider_path: {
            storageProvider: input.storageProvider,
            path: input.storageKey
          }
        },
        create: {
          kind: "cover",
          storageProvider: input.storageProvider,
          path: input.storageKey,
          publicUrl: input.url,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          checksum: input.checksum,
          status: "succeeded"
        },
        update: {
          publicUrl: input.url,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          checksum: input.checksum,
          status: "succeeded"
        }
      });

      return tx.lessonAsset.update({
        where: { id: input.assetId },
        data: {
          status: "succeeded",
          storageKey: input.storageKey,
          url: input.url,
          generatedAt: new Date(),
          error: null,
          unifiedAssetId: unified.id
        },
        include: {
          unifiedAsset: {
            select: { publicUrl: true }
          }
        }
      });
    });

    return toRecord(updated);
  }

  async markFailed(assetId: string, errorMessage: string): Promise<void> {
    await prisma.lessonAsset.update({
      where: { id: assetId },
      data: {
        status: "failed",
        error: errorMessage.slice(0, 500)
      }
    });
  }
}
