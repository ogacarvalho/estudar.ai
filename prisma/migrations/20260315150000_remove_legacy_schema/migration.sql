-- Remove legacy schema objects after migration to catalog backend.
DROP TABLE IF EXISTS "LessonAsset" CASCADE;
DROP TABLE IF EXISTS "LessonContent" CASCADE;
DROP TABLE IF EXISTS "LessonNode" CASCADE;
DROP TABLE IF EXISTS "Step" CASCADE;
DROP TABLE IF EXISTS "Phase" CASCADE;
DROP TABLE IF EXISTS "Course" CASCADE;

DROP TYPE IF EXISTS "CourseScope";
DROP TYPE IF EXISTS "CourseStatus";
DROP TYPE IF EXISTS "LessonAssetStatus";
DROP TYPE IF EXISTS "LessonAssetType";
DROP TYPE IF EXISTS "LessonDepth";
DROP TYPE IF EXISTS "LessonImageKind";
DROP TYPE IF EXISTS "OrderingMode";
