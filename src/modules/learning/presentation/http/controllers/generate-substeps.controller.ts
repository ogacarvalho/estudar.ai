import { NextResponse } from "next/server";
import { GenerateSubstepsUseCase } from "@/modules/learning/application/use-cases/generate-substeps.use-case";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const useCase = new GenerateSubstepsUseCase(repository);

export async function generateSubstepsController(stepId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(stepId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

