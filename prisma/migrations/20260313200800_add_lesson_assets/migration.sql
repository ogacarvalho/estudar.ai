-- CreateEnum
CREATE TYPE "LessonAssetType" AS ENUM ('image');

-- CreateEnum
CREATE TYPE "LessonAssetStatus" AS ENUM ('pending', 'processing', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "LessonImageKind" AS ENUM ('photo', 'illustration', 'diagram');

-- CreateTable
CREATE TABLE "LessonAsset" (
  "id" TEXT NOT NULL,
  "lessonNodeId" TEXT NOT NULL,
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

  CONSTRAINT "LessonAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LessonAsset_lessonNodeId_createdAt_idx" ON "LessonAsset"("lessonNodeId", "createdAt");

-- CreateIndex
CREATE INDEX "LessonAsset_lessonNodeId_status_idx" ON "LessonAsset"("lessonNodeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LessonAsset_lessonNodeId_promptHash_model_quality_width_height_key" ON "LessonAsset"("lessonNodeId", "promptHash", "model", "quality", "width", "height");

-- AddForeignKey
ALTER TABLE "LessonAsset" ADD CONSTRAINT "LessonAsset_lessonNodeId_fkey" FOREIGN KEY ("lessonNodeId") REFERENCES "LessonNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
