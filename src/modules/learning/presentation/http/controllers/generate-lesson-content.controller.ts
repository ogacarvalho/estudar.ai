import { NextResponse } from "next/server";
import { GenerateLessonContentUseCase } from "@/modules/learning/application/use-cases/generate-lesson-content.use-case";
import { parseGenerateLessonContentInput } from "@/modules/learning/presentation/http/dto/generate-lesson-content.input";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const useCase = new GenerateLessonContentUseCase(repository);

export async function generateLessonContentController(request: Request, nodeId: string): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parseGenerateLessonContentInput(body);

    const output = await useCase.execute({ nodeId, selection: input.ai });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
