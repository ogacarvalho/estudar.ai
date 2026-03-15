import type { GenerationStage } from "@prisma/client";
import type {
  GenerationJobRecord,
  GenerationJobRepositoryPort
} from "@/modules/generation/application/ports/generation-job-repository.port";

type Input = {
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

export class CreateGenerationJobUseCase {
  constructor(private readonly repository: GenerationJobRepositoryPort) {}

  async execute(input: Input): Promise<{ job: GenerationJobRecord }> {
    const job = await this.repository.create(input);
    return { job };
  }
}
