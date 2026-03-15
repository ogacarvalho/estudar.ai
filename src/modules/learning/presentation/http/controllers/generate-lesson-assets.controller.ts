import { NextResponse } from "next/server";
import { GenerateLessonAssetsUseCase } from "@/modules/learning/application/use-cases/generate-lesson-assets.use-case";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { OpenAIImageProvider } from "@/modules/learning/infrastructure/providers/openai-image.provider";
import { createAssetStorage } from "@/modules/learning/infrastructure/storage/create-asset-storage";
import { CreateGenerationJobUseCase } from "@/modules/generation/application/use-cases/create-generation-job.use-case";
import { PrismaGenerationJobRepository } from "@/modules/generation/infrastructure/persistence/prisma-generation-job.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLessonAssetRepository();
const provider = new OpenAIImageProvider();
const storage = createAssetStorage();
const jobRepository = new PrismaGenerationJobRepository();
const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);
const createJobUseCase = new CreateGenerationJobUseCase(jobRepository);

const ASYNC_GENERATION_ENABLED = process.env.ASYNC_GENERATION_ENABLED === "1";

export async function generateLessonAssetsController(
  lessonNodeId: string,
  request?: Request
): Promise<NextResponse> {
  try {
    const body = request ? ((await request.json().catch(() => ({}))) as Record<string, unknown>) : {};
    const assetId = body.assetId ? String(body.assetId) : undefined;

    if (ASYNC_GENERATION_ENABLED) {
      const output = await createJobUseCase.execute({
        targetType: "lesson_node",
        targetId: lessonNodeId,
        stage: "cover",
        maxAttempts: 5,
        priority: 0
      });
      return NextResponse.json(output, { status: 202 });
    }

    const output = await useCase.execute({ lessonNodeId, assetId });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
