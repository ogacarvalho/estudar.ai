-- Remove legacy enum value `diagram` and migrate data to `illustration`
ALTER TYPE "LessonImageKind" RENAME TO "LessonImageKind_old";

CREATE TYPE "LessonImageKind" AS ENUM ('photo', 'illustration');

ALTER TABLE "LessonAsset"
ALTER COLUMN "kind" TYPE "LessonImageKind"
USING (
  CASE
    WHEN "kind"::text = 'diagram' THEN 'illustration'
    ELSE "kind"::text
  END
)::"LessonImageKind";

DROP TYPE "LessonImageKind_old";
