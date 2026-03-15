import { prisma } from "@/shared/infra/prisma/client";
import type {
  CreateGenerationJobInput,
  GenerationJobRecord,
  GenerationJobRepositoryPort
} from "@/modules/generation/application/ports/generation-job-repository.port";

export class PrismaGenerationJobRepository implements GenerationJobRepositoryPort {
  async create(input: CreateGenerationJobInput): Promise<GenerationJobRecord> {
    return prisma.generationJob.create({
      data: {
        targetType: input.targetType,
        targetId: input.targetId,
        stage: input.stage,
        status: "pending",
        provider: input.provider,
        model: input.model,
        maxAttempts: input.maxAttempts,
        idempotencyKey: input.idempotencyKey,
        priority: input.priority,
        availableAt: input.availableAt ?? new Date()
      }
    });
  }

  async findById(jobId: string): Promise<GenerationJobRecord | null> {
    return prisma.generationJob.findUnique({
      where: { id: jobId }
    });
  }
}
