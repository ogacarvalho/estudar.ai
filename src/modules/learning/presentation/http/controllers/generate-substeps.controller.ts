import { NextResponse } from "next/server";
import { GenerateSubstepsUseCase } from "@/modules/learning/application/use-cases/generate-substeps.use-case";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { CreateGenerationJobUseCase } from "@/modules/generation/application/use-cases/create-generation-job.use-case";
import { PrismaGenerationJobRepository } from "@/modules/generation/infrastructure/persistence/prisma-generation-job.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const jobRepository = new PrismaGenerationJobRepository();
const useCase = new GenerateSubstepsUseCase(repository);
const createJobUseCase = new CreateGenerationJobUseCase(jobRepository);

const ASYNC_GENERATION_ENABLED = process.env.ASYNC_GENERATION_ENABLED === "1";

export async function generateSubstepsController(stepId: string): Promise<NextResponse> {
  try {
    if (ASYNC_GENERATION_ENABLED) {
      const output = await createJobUseCase.execute({
        targetType: "step",
        targetId: stepId,
        stage: "substeps",
        maxAttempts: 5,
        priority: 0
      });
      return NextResponse.json(output, { status: 202 });
    }

    const output = await useCase.execute(stepId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
