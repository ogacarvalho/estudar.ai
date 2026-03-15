import { NextResponse } from "next/server";
import { GetGenerationJobUseCase } from "@/modules/generation/application/use-cases/get-generation-job.use-case";
import { PrismaGenerationJobRepository } from "@/modules/generation/infrastructure/persistence/prisma-generation-job.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaGenerationJobRepository();
const useCase = new GetGenerationJobUseCase(repository);

export async function getGenerationJobController(jobId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(jobId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
