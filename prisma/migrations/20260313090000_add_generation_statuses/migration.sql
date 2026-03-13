-- CreateEnum
CREATE TYPE "GenerationStatus" AS ENUM ('idle', 'running', 'succeeded', 'failed');

-- AlterTable
ALTER TABLE "Step"
ADD COLUMN "substepsGenerationStatus" "GenerationStatus" NOT NULL DEFAULT 'idle',
ADD COLUMN "substepsGenerationError" TEXT,
ADD COLUMN "substepsGenerationAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "LessonNode"
ADD COLUMN "contentGenerationStatus" "GenerationStatus" NOT NULL DEFAULT 'idle',
ADD COLUMN "contentGenerationError" TEXT,
ADD COLUMN "contentGenerationAt" TIMESTAMP(3);

-- Backfill status for existing generated substeps
UPDATE "Step" s
SET
  "substepsGenerationStatus" = 'succeeded',
  "substepsGenerationAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1 FROM "LessonNode" ln WHERE ln."stepId" = s."id"
);

-- Backfill status for existing generated content
UPDATE "LessonNode" ln
SET
  "contentGenerationStatus" = 'succeeded',
  "contentGenerationAt" = CURRENT_TIMESTAMP
WHERE EXISTS (
  SELECT 1 FROM "LessonContent" lc WHERE lc."lessonNodeId" = ln."id"
);

