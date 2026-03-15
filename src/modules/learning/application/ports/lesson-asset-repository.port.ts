import type { LessonImageKind } from "@/lib/types/lesson";

export type LessonAssetStatus = "pending" | "processing" | "succeeded" | "failed";

export type PersistableImagePlan = {
  shouldGenerate: boolean;
  kind: LessonImageKind;
  prompt: string;
  altText: string;
  caption: string | null;
};

export type LessonAssetRecord = {
  id: string;
  lessonNodeId: string;
  status: LessonAssetStatus;
  kind: Exclude<LessonImageKind, "none">;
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
};

export type LessonNodeForAssetGeneration = {
  id: string;
};

export type UnifiedStorageProvider = "local" | "r2" | "supabase" | "b2";

export interface LessonAssetRepositoryPort {
  upsertPendingFromPlan(input: {
    lessonNodeId: string;
    plan: PersistableImagePlan;
    model: string;
    quality: string;
    width: number;
    height: number;
  }): Promise<LessonAssetRecord | null>;
  findLatestSucceededByLessonNodeId(lessonNodeId: string): Promise<LessonAssetRecord | null>;
  findNextPendingOrFailedByLessonNodeId(lessonNodeId: string): Promise<LessonAssetRecord | null>;
  findById(assetId: string): Promise<LessonAssetRecord | null>;
  findLessonNodeForAssetGeneration(lessonNodeId: string): Promise<LessonNodeForAssetGeneration | null>;
  countQueuedOrGeneratedByLessonNodeId(lessonNodeId: string): Promise<number>;
  countQueuedOrGeneratedByCourseId(courseId: string): Promise<number>;
  tryStartProcessing(assetId: string): Promise<boolean>;
  markSucceeded(input: {
    assetId: string;
    storageKey: string;
    url: string;
    storageProvider: UnifiedStorageProvider;
    mimeType: string;
    sizeBytes: number;
    checksum: string;
  }): Promise<LessonAssetRecord>;
  markFailed(assetId: string, errorMessage: string): Promise<void>;
}
