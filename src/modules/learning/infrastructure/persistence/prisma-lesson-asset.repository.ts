import { createHash } from "node:crypto";
import type { LessonImageKind } from "@/lib/types/lesson";
import type {
  LessonAssetRecord,
  LessonAssetRepositoryPort,
  PersistableImagePlan,
  UnifiedStorageProvider
} from "@/modules/learning/application/ports/lesson-asset-repository.port";
import { prisma } from "@/shared/infra/prisma/client";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function toRecord(input: {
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
}): LessonAssetRecord {
  return {
    id: input.id,
    lessonNodeId: input.lessonNodeId,
    status: input.status,
    kind: input.kind,
    prompt: input.prompt,
    promptHash: input.promptHash,
    model: input.model,
    quality: input.quality,
    width: input.width,
    height: input.height,
    altText: input.altText,
    caption: input.caption,
    storageKey: input.storageKey,
    url: input.url,
    error: input.error,
    generatedAt: input.generatedAt,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt
  };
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
    if (!input.plan.shouldGenerate || input.plan.kind === "none") return null;

    const kind = (input.plan.kind === "photo" ? "photo" : "illustration") as LessonImageKind;
    const prompt = input.plan.prompt.trim();
    const promptHash = sha256(prompt.toLowerCase());

    const created = await prisma.catalogLessonNodeAsset.upsert({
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
        kind: kind === "photo" ? "photo" : "illustration",
        prompt,
        promptHash,
        model: input.model,
        quality: input.quality,
        width: input.width,
        height: input.height,
        altText: input.plan.altText,
        caption: input.plan.caption
      },
      update: {
        status: "pending",
        error: null,
        prompt,
        altText: input.plan.altText,
        caption: input.plan.caption,
        kind: kind === "photo" ? "photo" : "illustration"
      }
    });

    return toRecord(created);
  }

  async findLatestSucceededByLessonNodeId(lessonNodeId: string): Promise<LessonAssetRecord | null> {
    const found = await prisma.catalogLessonNodeAsset.findFirst({
      where: {
        lessonNodeId,
        status: "succeeded"
      },
      orderBy: { updatedAt: "desc" }
    });
    return found ? toRecord(found) : null;
  }

  async findNextPendingOrFailedByLessonNodeId(lessonNodeId: string): Promise<LessonAssetRecord | null> {
    const found = await prisma.catalogLessonNodeAsset.findFirst({
      where: {
        lessonNodeId,
        status: { in: ["pending", "failed"] }
      },
      orderBy: { createdAt: "asc" }
    });
    return found ? toRecord(found) : null;
  }

  async findById(assetId: string): Promise<LessonAssetRecord | null> {
    const found = await prisma.catalogLessonNodeAsset.findUnique({ where: { id: assetId } });
    return found ? toRecord(found) : null;
  }

  async findLessonNodeForAssetGeneration(lessonNodeId: string): Promise<{ id: string } | null> {
    const node = await prisma.catalogLessonNode.findUnique({ where: { id: lessonNodeId }, select: { id: true } });
    return node || null;
  }

  async countQueuedOrGeneratedByLessonNodeId(lessonNodeId: string): Promise<number> {
    return prisma.catalogLessonNodeAsset.count({
      where: {
        lessonNodeId,
        status: { in: ["pending", "processing", "succeeded"] }
      }
    });
  }

  async countQueuedOrGeneratedByCourseId(courseId: string): Promise<number> {
    return prisma.catalogLessonNodeAsset.count({
      where: {
        lessonNode: {
          lesson: {
            module: {
              courseVersion: {
                variantId: courseId
              }
            }
          }
        },
        status: { in: ["pending", "processing", "succeeded"] }
      }
    });
  }

  async tryStartProcessing(assetId: string): Promise<boolean> {
    const updated = await prisma.catalogLessonNodeAsset.updateMany({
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
    return prisma.$transaction(async (tx) => {
      const lessonAsset = await tx.catalogLessonNodeAsset.findUniqueOrThrow({ where: { id: input.assetId } });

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
        },
        select: { id: true }
      });

      const updated = await tx.catalogLessonNodeAsset.update({
        where: { id: input.assetId },
        data: {
          status: "succeeded",
          storageKey: input.storageKey,
          url: input.url,
          error: null,
          generatedAt: new Date(),
          unifiedAssetId: unified.id
        }
      });

      return toRecord(updated);
    });
  }

  async markFailed(assetId: string, errorMessage: string): Promise<void> {
    await prisma.catalogLessonNodeAsset.update({
      where: { id: assetId },
      data: {
        status: "failed",
        error: errorMessage.slice(0, 2000)
      }
    });
  }
}
