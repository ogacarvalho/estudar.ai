-- CreateTable
CREATE TABLE "generation_audit" (
    "id" TEXT NOT NULL,
    "traceId" TEXT NOT NULL,
    "jobId" TEXT,
    "stage" TEXT NOT NULL,
    "targetType" TEXT,
    "targetId" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "latencyMs" INTEGER,
    "inputHash" TEXT NOT NULL,
    "outputHash" TEXT,
    "inputPreview" TEXT,
    "outputPreview" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "generation_audit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generation_audit_payload" (
    "auditId" TEXT NOT NULL,
    "inputPayload" JSONB NOT NULL,
    "outputPayload" JSONB,

    CONSTRAINT "generation_audit_payload_pkey" PRIMARY KEY ("auditId")
);

-- CreateIndex
CREATE INDEX "generation_audit_createdAt_idx" ON "generation_audit"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "generation_audit_stage_status_createdAt_idx" ON "generation_audit"("stage", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "generation_audit_targetType_targetId_createdAt_idx" ON "generation_audit"("targetType", "targetId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "generation_audit_jobId_idx" ON "generation_audit"("jobId");

-- AddForeignKey
ALTER TABLE "generation_audit" ADD CONSTRAINT "generation_audit_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "generation_job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_audit_payload" ADD CONSTRAINT "generation_audit_payload_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "generation_audit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
