-- CreateEnum
CREATE TYPE "CatalogStatus" AS ENUM ('draft', 'active', 'archived');

-- CreateEnum
CREATE TYPE "CourseLanguage" AS ENUM ('pt', 'en', 'es');

-- CreateEnum
CREATE TYPE "CourseLevel" AS ENUM ('basic', 'medium', 'advanced');

-- CreateEnum
CREATE TYPE "CourseVersionStatus" AS ENUM ('draft', 'partial', 'published', 'archived', 'failed');

-- CreateEnum
CREATE TYPE "GenerationStage" AS ENUM ('outline', 'substeps', 'lesson_content', 'tts', 'cover');

-- CreateEnum
CREATE TYPE "GenerationJobStatus" AS ENUM ('pending', 'running', 'succeeded', 'failed', 'canceled');

-- CreateEnum
CREATE TYPE "AssetKind" AS ENUM ('cover', 'lesson_audio', 'audiobook', 'pdf', 'epub', 'certificate');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('pending', 'processing', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "AssetStorageProvider" AS ENUM ('r2', 'supabase', 'b2', 'local');

-- CreateEnum
CREATE TYPE "PromptTemplateKind" AS ENUM ('outline', 'substeps', 'lesson_content', 'tts', 'cover');

-- CreateEnum
CREATE TYPE "UserLessonProgressStatus" AS ENUM ('not_started', 'in_progress', 'completed');

-- CreateTable
CREATE TABLE "category" (
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "depth" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_family" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "primaryCategoryId" TEXT,
    "status" "CatalogStatus" NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_family_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_variant" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "language" "CourseLanguage" NOT NULL,
    "level" "CourseLevel" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "CatalogStatus" NOT NULL DEFAULT 'draft',
    "currentVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_variant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_version" (
    "id" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "generationJobId" TEXT,
    "sourcePromptId" TEXT,
    "outlineHash" TEXT,
    "contentHash" TEXT,
    "status" "CourseVersionStatus" NOT NULL DEFAULT 'draft',
    "generationStage" "GenerationStage" NOT NULL DEFAULT 'outline',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "module" (
    "id" TEXT NOT NULL,
    "courseVersionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "module_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson" (
    "id" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "status" "CatalogStatus" NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_content" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "markdown" TEXT NOT NULL,
    "ttsStatus" "GenerationStatus" NOT NULL DEFAULT 'idle',
    "audioAssetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_family_category" (
    "familyId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_family_category_pkey" PRIMARY KEY ("familyId","categoryId")
);

-- CreateTable
CREATE TABLE "prompt_template" (
    "id" TEXT NOT NULL,
    "kind" "PromptTemplateKind" NOT NULL,
    "template" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prompt_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generation_prompt" (
    "id" TEXT NOT NULL,
    "templateId" TEXT,
    "renderedPrompt" TEXT NOT NULL,
    "normalizedPrompt" TEXT NOT NULL,
    "promptHash" TEXT NOT NULL,
    "titleNormalized" TEXT,
    "language" "CourseLanguage" NOT NULL,
    "level" "CourseLevel" NOT NULL,
    "categoryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generation_prompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generation_job" (
    "id" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "stage" "GenerationStage" NOT NULL,
    "status" "GenerationJobStatus" NOT NULL DEFAULT 'pending',
    "provider" TEXT,
    "model" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "error" TEXT,
    "lastError" TEXT,
    "idempotencyKey" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedBy" TEXT,
    "lockedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "generation_job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset" (
    "id" TEXT NOT NULL,
    "kind" "AssetKind" NOT NULL,
    "storageProvider" "AssetStorageProvider" NOT NULL,
    "path" TEXT NOT NULL,
    "publicUrl" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "status" "AssetStatus" NOT NULL DEFAULT 'pending',
    "createdByJobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_course_enrollment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseVariantId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "progressPercent" INTEGER NOT NULL DEFAULT 0,
    "lastLessonId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_course_enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_lesson_progress" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "status" "UserLessonProgressStatus" NOT NULL DEFAULT 'not_started',
    "consumedSeconds" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_lesson_progress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "category_parentId_idx" ON "category"("parentId");

-- CreateIndex
CREATE INDEX "category_path_idx" ON "category"("path");

-- CreateIndex
CREATE UNIQUE INDEX "category_slug_key" ON "category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "category_path_key" ON "category"("path");

-- CreateIndex
CREATE UNIQUE INDEX "course_family_slug_key" ON "course_family"("slug");

-- CreateIndex
CREATE INDEX "course_family_status_createdAt_idx" ON "course_family"("status", "createdAt");

-- CreateIndex
CREATE INDEX "course_variant_status_language_level_createdAt_idx" ON "course_variant"("status", "language", "level", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "course_variant_familyId_language_level_key" ON "course_variant"("familyId", "language", "level");

-- CreateIndex
CREATE INDEX "course_version_variantId_status_createdAt_idx" ON "course_version"("variantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "course_version_outlineHash_idx" ON "course_version"("outlineHash");

-- CreateIndex
CREATE UNIQUE INDEX "course_version_variantId_versionNumber_key" ON "course_version"("variantId", "versionNumber");

-- CreateIndex
CREATE INDEX "module_courseVersionId_sortOrder_idx" ON "module"("courseVersionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "module_courseVersionId_sortOrder_key" ON "module"("courseVersionId", "sortOrder");

-- CreateIndex
CREATE INDEX "lesson_moduleId_sortOrder_idx" ON "lesson"("moduleId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_moduleId_sortOrder_key" ON "lesson"("moduleId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_content_lessonId_key" ON "lesson_content"("lessonId");

-- CreateIndex
CREATE INDEX "lesson_content_ttsStatus_createdAt_idx" ON "lesson_content"("ttsStatus", "createdAt");

-- CreateIndex
CREATE INDEX "course_family_category_categoryId_isPrimary_idx" ON "course_family_category"("categoryId", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_template_kind_version_key" ON "prompt_template"("kind", "version");

-- CreateIndex
CREATE INDEX "generation_prompt_promptHash_language_level_categoryId_idx" ON "generation_prompt"("promptHash", "language", "level", "categoryId");

-- CreateIndex
CREATE INDEX "generation_prompt_titleNormalized_categoryId_language_level_idx" ON "generation_prompt"("titleNormalized", "categoryId", "language", "level");

-- CreateIndex
CREATE UNIQUE INDEX "generation_job_idempotencyKey_key" ON "generation_job"("idempotencyKey");

-- CreateIndex
CREATE INDEX "generation_job_status_availableAt_idx" ON "generation_job"("status", "availableAt");

-- CreateIndex
CREATE INDEX "generation_job_targetType_targetId_stage_idx" ON "generation_job"("targetType", "targetId", "stage");

-- CreateIndex
CREATE INDEX "generation_job_lockedAt_idx" ON "generation_job"("lockedAt");

-- CreateIndex
CREATE INDEX "asset_kind_status_createdAt_idx" ON "asset"("kind", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "asset_storageProvider_path_key" ON "asset"("storageProvider", "path");

-- CreateIndex
CREATE INDEX "user_course_enrollment_userId_updatedAt_idx" ON "user_course_enrollment"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_course_enrollment_userId_courseVariantId_key" ON "user_course_enrollment"("userId", "courseVariantId");

-- CreateIndex
CREATE INDEX "user_lesson_progress_status_updatedAt_idx" ON "user_lesson_progress"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_lesson_progress_enrollmentId_lessonId_key" ON "user_lesson_progress"("enrollmentId", "lessonId");

-- AddForeignKey
ALTER TABLE "category" ADD CONSTRAINT "category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_family" ADD CONSTRAINT "course_family_primaryCategoryId_fkey" FOREIGN KEY ("primaryCategoryId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_variant" ADD CONSTRAINT "course_variant_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "course_family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_variant" ADD CONSTRAINT "course_variant_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "course_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_version" ADD CONSTRAINT "course_version_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "course_variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_version" ADD CONSTRAINT "course_version_generationJobId_fkey" FOREIGN KEY ("generationJobId") REFERENCES "generation_job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_version" ADD CONSTRAINT "course_version_sourcePromptId_fkey" FOREIGN KEY ("sourcePromptId") REFERENCES "generation_prompt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module" ADD CONSTRAINT "module_courseVersionId_fkey" FOREIGN KEY ("courseVersionId") REFERENCES "course_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson" ADD CONSTRAINT "lesson_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "module"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_content" ADD CONSTRAINT "lesson_content_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_content" ADD CONSTRAINT "lesson_content_audioAssetId_fkey" FOREIGN KEY ("audioAssetId") REFERENCES "asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_family_category" ADD CONSTRAINT "course_family_category_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "course_family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_family_category" ADD CONSTRAINT "course_family_category_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_prompt" ADD CONSTRAINT "generation_prompt_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "prompt_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_prompt" ADD CONSTRAINT "generation_prompt_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_createdByJobId_fkey" FOREIGN KEY ("createdByJobId") REFERENCES "generation_job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_course_enrollment" ADD CONSTRAINT "user_course_enrollment_courseVariantId_fkey" FOREIGN KEY ("courseVariantId") REFERENCES "course_variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_course_enrollment" ADD CONSTRAINT "user_course_enrollment_lastLessonId_fkey" FOREIGN KEY ("lastLessonId") REFERENCES "lesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_lesson_progress" ADD CONSTRAINT "user_lesson_progress_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "user_course_enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_lesson_progress" ADD CONSTRAINT "user_lesson_progress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

