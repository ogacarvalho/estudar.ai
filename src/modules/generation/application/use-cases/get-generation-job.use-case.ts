import type {
  GenerationJobRecord,
  GenerationJobRepositoryPort
} from "@/modules/generation/application/ports/generation-job-repository.port";
import { AppError } from "@/shared/kernel/app-error";

export class GetGenerationJobUseCase {
  constructor(private readonly repository: GenerationJobRepositoryPort) {}

  async execute(jobId: string): Promise<{ job: GenerationJobRecord }> {
    const job = await this.repository.findById(jobId);

    if (!job) {
      throw new AppError({
        code: "NOT_FOUND",
        statusCode: 404,
        message: "Job de geracao nao encontrado."
      });
    }

    return { job };
  }
}
