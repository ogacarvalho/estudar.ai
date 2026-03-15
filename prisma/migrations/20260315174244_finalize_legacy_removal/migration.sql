/*
  Warnings:

  - You are about to drop the `Course` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LessonAsset` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LessonContent` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `LessonNode` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Phase` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Step` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "LessonAsset" DROP CONSTRAINT "LessonAsset_lessonNodeId_fkey";

-- DropForeignKey
ALTER TABLE "LessonAsset" DROP CONSTRAINT "LessonAsset_unifiedAssetId_fkey";

-- DropForeignKey
ALTER TABLE "LessonContent" DROP CONSTRAINT "LessonContent_lessonNodeId_fkey";

-- DropForeignKey
ALTER TABLE "LessonNode" DROP CONSTRAINT "LessonNode_stepId_fkey";

-- DropForeignKey
ALTER TABLE "Phase" DROP CONSTRAINT "Phase_courseId_fkey";

-- DropForeignKey
ALTER TABLE "Step" DROP CONSTRAINT "Step_phaseId_fkey";

-- DropTable
DROP TABLE "Course";

-- DropTable
DROP TABLE "LessonAsset";

-- DropTable
DROP TABLE "LessonContent";

-- DropTable
DROP TABLE "LessonNode";

-- DropTable
DROP TABLE "Phase";

-- DropTable
DROP TABLE "Step";

-- DropEnum
DROP TYPE "CourseScope";

-- DropEnum
DROP TYPE "CourseStatus";

-- DropEnum
DROP TYPE "LessonAssetStatus";

-- DropEnum
DROP TYPE "LessonAssetType";

-- DropEnum
DROP TYPE "LessonDepth";

-- DropEnum
DROP TYPE "LessonImageKind";

-- DropEnum
DROP TYPE "OrderingMode";
