-- CreateEnum
CREATE TYPE "LessonDepth" AS ENUM ('light', 'normal', 'deep');

-- CreateEnum
CREATE TYPE "LessonAssetType" AS ENUM ('image');

-- CreateEnum
CREATE TYPE "LessonAssetStatus" AS ENUM ('pending', 'processing', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "LessonImageKind" AS ENUM ('photo', 'illustration');

-- AlterTable
ALTER TABLE "lesson" ADD COLUMN     "substepsGenerationAt" TIMESTAMP(3),
ADD COLUMN     "substepsGenerationError" TEXT,
ADD COLUMN     "substepsGenerationStatus" "GenerationStatus" NOT NULL DEFAULT 'idle';

-- CreateTable
CREATE TABLE "lesson_node" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "depth" "LessonDepth" NOT NULL DEFAULT 'normal',
    "expectedConcepts" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "contentGenerationStatus" "GenerationStatus" NOT NULL DEFAULT 'idle',
    "contentGenerationError" TEXT,
    "contentGenerationAt" TIMESTAMP(3),

    CONSTRAINT "lesson_node_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_node_content" (
    "id" TEXT NOT NULL,
    "lessonNodeId" TEXT NOT NULL,
    "contentJson" JSONB,
    "contentRaw" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lesson_node_content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_node_asset" (
    "id" TEXT NOT NULL,
    "lessonNodeId" TEXT NOT NULL,
    "unifiedAssetId" TEXT,
    "type" "LessonAssetType" NOT NULL,
    "status" "LessonAssetStatus" NOT NULL DEFAULT 'pending',
    "kind" "LessonImageKind" NOT NULL,
    "prompt" TEXT NOT NULL,
    "promptHash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "quality" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "altText" TEXT NOT NULL,
    "caption" TEXT,
    "storageKey" TEXT,
    "url" TEXT,
    "error" TEXT,
    "generatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_node_asset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lesson_node_lessonId_sortOrder_idx" ON "lesson_node"("lessonId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_node_lessonId_sortOrder_key" ON "lesson_node"("lessonId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_node_content_lessonNodeId_key" ON "lesson_node_content"("lessonNodeId");

-- CreateIndex
CREATE INDEX "lesson_node_asset_lessonNodeId_createdAt_idx" ON "lesson_node_asset"("lessonNodeId", "createdAt");

-- CreateIndex
CREATE INDEX "lesson_node_asset_lessonNodeId_status_idx" ON "lesson_node_asset"("lessonNodeId", "status");

-- CreateIndex
CREATE INDEX "lesson_node_asset_unifiedAssetId_idx" ON "lesson_node_asset"("unifiedAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_node_asset_lessonNodeId_promptHash_model_quality_wid_key" ON "lesson_node_asset"("lessonNodeId", "promptHash", "model", "quality", "width", "height");

-- AddForeignKey
ALTER TABLE "lesson_node" ADD CONSTRAINT "lesson_node_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_node_content" ADD CONSTRAINT "lesson_node_content_lessonNodeId_fkey" FOREIGN KEY ("lessonNodeId") REFERENCES "lesson_node"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_node_asset" ADD CONSTRAINT "lesson_node_asset_lessonNodeId_fkey" FOREIGN KEY ("lessonNodeId") REFERENCES "lesson_node"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_node_asset" ADD CONSTRAINT "lesson_node_asset_unifiedAssetId_fkey" FOREIGN KEY ("unifiedAssetId") REFERENCES "asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
