-- CreateEnum
CREATE TYPE "CourseScope" AS ENUM ('small', 'medium', 'large');

-- CreateEnum
CREATE TYPE "LessonDepth" AS ENUM ('light', 'normal', 'deep');

-- CreateEnum
CREATE TYPE "StepContentStatus" AS ENUM ('ready', 'stale', 'failed');

-- AlterTable
ALTER TABLE "Course"
ADD COLUMN     "inferredOrderingMode" "OrderingMode",
ADD COLUMN     "scope" "CourseScope" NOT NULL DEFAULT 'medium';

-- AlterTable
ALTER TABLE "Phase"
ADD COLUMN     "objective" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "estimatedDepth" "LessonDepth" NOT NULL DEFAULT 'normal';

-- AlterTable
ALTER TABLE "Step"
ADD COLUMN     "objective" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "StepContent"
ADD COLUMN     "contentJson" JSONB,
ADD COLUMN     "contentRaw" TEXT,
ADD COLUMN     "status" "StepContentStatus" NOT NULL DEFAULT 'ready',
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- Migrate legacy content text into contentRaw and clear old field
UPDATE "StepContent"
SET "contentRaw" = "content"
WHERE "contentRaw" IS NULL;

ALTER TABLE "StepContent" DROP COLUMN "content";
