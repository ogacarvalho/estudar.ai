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

    CONSTRAINT "LessonNode_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "LessonNode_stepId_order_key" ON "LessonNode"("stepId", "order");

-- CreateIndex
CREATE INDEX "LessonNode_stepId_order_idx" ON "LessonNode"("stepId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "LessonContent_lessonNodeId_key" ON "LessonContent"("lessonNodeId");

-- AddForeignKey
ALTER TABLE "LessonNode" ADD CONSTRAINT "LessonNode_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "Step"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonContent" ADD CONSTRAINT "LessonContent_lessonNodeId_fkey" FOREIGN KEY ("lessonNodeId") REFERENCES "LessonNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill one legacy node per step for existing rows
INSERT INTO "LessonNode" ("id", "stepId", "title", "objective", "order", "depth", "expectedConcepts", "createdAt")
SELECT
  concat('legacy_', s."id"),
  s."id",
  s."title",
  COALESCE(NULLIF(s."objective", ''), s."description"),
  1,
  'normal'::"LessonDepth",
  NULL,
  CURRENT_TIMESTAMP
FROM "Step" s
LEFT JOIN "LessonNode" ln ON ln."stepId" = s."id" AND ln."order" = 1
WHERE ln."id" IS NULL;

-- Backfill legacy content into LessonContent
INSERT INTO "LessonContent" ("id", "lessonNodeId", "contentJson", "contentRaw", "version", "generatedAt")
SELECT
  sc."id",
  concat('legacy_', sc."stepId"),
  sc."contentJson",
  sc."contentRaw",
  sc."version",
  sc."generatedAt"
FROM "StepContent" sc
LEFT JOIN "LessonContent" lc ON lc."lessonNodeId" = concat('legacy_', sc."stepId")
WHERE lc."id" IS NULL;

-- Drop legacy table and enum
DROP TABLE "StepContent";
DROP TYPE "StepContentStatus";
