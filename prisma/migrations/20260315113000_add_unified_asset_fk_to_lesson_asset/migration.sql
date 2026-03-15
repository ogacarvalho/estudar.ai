ALTER TABLE "LessonAsset"
ADD COLUMN "unifiedAssetId" TEXT;

CREATE INDEX "LessonAsset_unifiedAssetId_idx" ON "LessonAsset"("unifiedAssetId");

ALTER TABLE "LessonAsset"
ADD CONSTRAINT "LessonAsset_unifiedAssetId_fkey"
FOREIGN KEY ("unifiedAssetId") REFERENCES "asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
