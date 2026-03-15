import { NextResponse } from "next/server";
import { parseGenerateLessonContentInput } from "@/modules/learning/presentation/http/dto/generate-lesson-content.input";
import { GenerateLessonContentUseCase } from "@/modules/learning/application/use-cases/generate-lesson-content.use-case";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const assetRepository = new PrismaLessonAssetRepository();
const useCase = new GenerateLessonContentUseCase(repository, assetRepository);

export async function generateLessonContentController(request: Request, nodeId: string): Promise<NextResponse> {
  try {
    const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parseGenerateLessonContentInput(payload);
    const output = await useCase.execute({ nodeId, selection: input.ai });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
