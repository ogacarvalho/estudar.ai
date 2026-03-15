import type { GenerationJobStatus, GenerationStage } from "@prisma/client";

export type CreateGenerationJobInput = {
  targetType: string;
  targetId: string;
  stage: GenerationStage;
  provider?: string;
  model?: string;
  maxAttempts: number;
  idempotencyKey?: string;
  priority: number;
  availableAt?: Date;
};

export type GenerationJobRecord = {
  id: string;
  targetType: string;
  targetId: string;
  stage: GenerationStage;
  status: GenerationJobStatus;
  provider: string | null;
  model: string | null;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  lastError: string | null;
  idempotencyKey: string | null;
  priority: number;
  availableAt: Date;
  lockedBy: string | null;
  lockedAt: Date | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export interface GenerationJobRepositoryPort {
  create(input: CreateGenerationJobInput): Promise<GenerationJobRecord>;
  findById(jobId: string): Promise<GenerationJobRecord | null>;
}
