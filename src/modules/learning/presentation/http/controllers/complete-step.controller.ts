import { NextResponse } from "next/server";
import { CompleteStepUseCase } from "@/modules/learning/application/use-cases/complete-step.use-case";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const useCase = new CompleteStepUseCase(repository);

export async function completeStepController(stepId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(stepId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

