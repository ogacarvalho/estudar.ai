import { NextResponse } from "next/server";
import { parseAISelection } from "@/lib/validation/course";
import { GenerateLessonContentUseCase } from "@/modules/learning/application/use-cases/generate-lesson-content.use-case";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const useCase = new GenerateLessonContentUseCase(repository);

export async function generateLessonContentController(request: Request, nodeId: string): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    let ai;
    try {
      ai = parseAISelection(body.ai);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Payload invalido.";
      throw validationError(message);
    }

    const output = await useCase.execute({ nodeId, selection: ai });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

