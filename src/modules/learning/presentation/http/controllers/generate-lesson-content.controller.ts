import { NextResponse } from "next/server";
import { GenerateLessonContentUseCase } from "@/modules/learning/application/use-cases/generate-lesson-content.use-case";
import { parseGenerateLessonContentInput } from "@/modules/learning/presentation/http/dto/generate-lesson-content.input";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { CreateGenerationJobUseCase } from "@/modules/generation/application/use-cases/create-generation-job.use-case";
import { PrismaGenerationJobRepository } from "@/modules/generation/infrastructure/persistence/prisma-generation-job.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const assetRepository = new PrismaLessonAssetRepository();
const jobRepository = new PrismaGenerationJobRepository();
const useCase = new GenerateLessonContentUseCase(repository, assetRepository);
const createJobUseCase = new CreateGenerationJobUseCase(jobRepository);

const ASYNC_GENERATION_ENABLED = process.env.ASYNC_GENERATION_ENABLED === "1";

export async function generateLessonContentController(request: Request, nodeId: string): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parseGenerateLessonContentInput(body);

    if (ASYNC_GENERATION_ENABLED) {
      const output = await createJobUseCase.execute({
        targetType: "lesson_node",
        targetId: nodeId,
        stage: "lesson_content",
        provider: input.ai?.provider,
        model: input.ai?.model,
        maxAttempts: 5,
        priority: 0
      });
      return NextResponse.json(output, { status: 202 });
    }

    const output = await useCase.execute({ nodeId, selection: input.ai });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
