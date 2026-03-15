-- CreateEnum
CREATE TYPE "OrderingMode" AS ENUM ('foundational', 'market');

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('draft', 'active', 'completed');

-- CreateEnum
CREATE TYPE "CourseScope" AS ENUM ('small', 'medium', 'large');

-- CreateEnum
CREATE TYPE "LessonDepth" AS ENUM ('light', 'normal', 'deep');

-- CreateEnum
CREATE TYPE "LessonAssetType" AS ENUM ('image');

-- CreateEnum
CREATE TYPE "LessonAssetStatus" AS ENUM ('pending', 'processing', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "LessonImageKind" AS ENUM ('photo', 'illustration');

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "orderingMode" "OrderingMode" NOT NULL,
    "inferredOrderingMode" "OrderingMode",
    "scope" "CourseScope" NOT NULL DEFAULT 'medium',
    "status" "CourseStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Phase" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "objective" TEXT NOT NULL DEFAULT '',
    "estimatedDepth" "LessonDepth" NOT NULL DEFAULT 'normal',
    "order" INTEGER NOT NULL,

    CONSTRAINT "Phase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Step" (
    "id" TEXT NOT NULL,
    "phaseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "objective" TEXT NOT NULL DEFAULT '',
    "order" INTEGER NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "substepsGenerationStatus" "GenerationStatus" NOT NULL DEFAULT 'idle',
    "substepsGenerationError" TEXT,
    "substepsGenerationAt" TIMESTAMP(3),

    CONSTRAINT "Step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonNode" (
    "id" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "depth" "LessonDepth" NOT NULL DEFAULT 'normal',
    "expectedConcepts" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contentGenerationStatus" "GenerationStatus" NOT NULL DEFAULT 'idle',
    "contentGenerationError" TEXT,
    "contentGenerationAt" TIMESTAMP(3),

    CONSTRAINT "LessonNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonAsset" (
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

    CONSTRAINT "LessonAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonContent" (
    "id" TEXT NOT NULL,
    "lessonNodeId" TEXT NOT NULL,
    "contentJson" JSONB,
    "contentRaw" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonContent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Course_createdAt_idx" ON "Course"("createdAt");

-- CreateIndex
CREATE INDEX "Phase_courseId_idx" ON "Phase"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "Phase_courseId_order_key" ON "Phase"("courseId", "order");

-- CreateIndex
CREATE INDEX "Step_phaseId_idx" ON "Step"("phaseId");

-- CreateIndex
CREATE UNIQUE INDEX "Step_phaseId_order_key" ON "Step"("phaseId", "order");

-- CreateIndex
CREATE INDEX "LessonNode_stepId_order_idx" ON "LessonNode"("stepId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "LessonNode_stepId_order_key" ON "LessonNode"("stepId", "order");

-- CreateIndex
CREATE INDEX "LessonAsset_lessonNodeId_createdAt_idx" ON "LessonAsset"("lessonNodeId", "createdAt");

-- CreateIndex
CREATE INDEX "LessonAsset_lessonNodeId_status_idx" ON "LessonAsset"("lessonNodeId", "status");

-- CreateIndex
CREATE INDEX "LessonAsset_unifiedAssetId_idx" ON "LessonAsset"("unifiedAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonAsset_lessonNodeId_promptHash_model_quality_width_hei_key" ON "LessonAsset"("lessonNodeId", "promptHash", "model", "quality", "width", "height");

-- CreateIndex
CREATE UNIQUE INDEX "LessonContent_lessonNodeId_key" ON "LessonContent"("lessonNodeId");

-- AddForeignKey
ALTER TABLE "Phase" ADD CONSTRAINT "Phase_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Step" ADD CONSTRAINT "Step_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "Phase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonNode" ADD CONSTRAINT "LessonNode_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "Step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonAsset" ADD CONSTRAINT "LessonAsset_lessonNodeId_fkey" FOREIGN KEY ("lessonNodeId") REFERENCES "LessonNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonAsset" ADD CONSTRAINT "LessonAsset_unifiedAssetId_fkey" FOREIGN KEY ("unifiedAssetId") REFERENCES "asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonContent" ADD CONSTRAINT "LessonContent_lessonNodeId_fkey" FOREIGN KEY ("lessonNodeId") REFERENCES "LessonNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
