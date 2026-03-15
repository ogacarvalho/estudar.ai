-- CreateEnum
CREATE TYPE "CatalogSeedStatus" AS ENUM ('pending', 'queued', 'generated', 'skipped_duplicate', 'failed');

-- CreateTable
CREATE TABLE "catalog_seed_item" (
    "id" TEXT NOT NULL,
    "roundKey" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "promptHash" TEXT NOT NULL,
    "language" "CourseLanguage" NOT NULL DEFAULT 'pt',
    "level" "CourseLevel" NOT NULL DEFAULT 'basic',
    "scope" TEXT NOT NULL DEFAULT 'small',
    "rank" INTEGER,
    "sourceModel" TEXT,
    "status" "CatalogSeedStatus" NOT NULL DEFAULT 'pending',
    "failureReason" TEXT,
    "courseVariantId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_seed_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "catalog_seed_item_roundKey_status_createdAt_idx" ON "catalog_seed_item"("roundKey", "status", "createdAt");

-- CreateIndex
CREATE INDEX "catalog_seed_item_categoryId_status_createdAt_idx" ON "catalog_seed_item"("categoryId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_seed_item_categoryId_language_level_titleNormalized_key" ON "catalog_seed_item"("categoryId", "language", "level", "titleNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_seed_item_promptHash_language_level_categoryId_key" ON "catalog_seed_item"("promptHash", "language", "level", "categoryId");

-- AddForeignKey
ALTER TABLE "catalog_seed_item" ADD CONSTRAINT "catalog_seed_item_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_seed_item" ADD CONSTRAINT "catalog_seed_item_courseVariantId_fkey" FOREIGN KEY ("courseVariantId") REFERENCES "course_variant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
