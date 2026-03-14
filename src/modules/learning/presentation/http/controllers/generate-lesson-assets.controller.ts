import { NextResponse } from "next/server";
import { GenerateLessonAssetsUseCase } from "@/modules/learning/application/use-cases/generate-lesson-assets.use-case";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { OpenAIImageProvider } from "@/modules/learning/infrastructure/providers/openai-image.provider";
import { LocalAssetStorage } from "@/modules/learning/infrastructure/storage/local-asset-storage";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLessonAssetRepository();
const provider = new OpenAIImageProvider();
const storage = new LocalAssetStorage();
const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);

export async function generateLessonAssetsController(
  lessonNodeId: string,
  request?: Request
): Promise<NextResponse> {
  try {
    const body = request ? ((await request.json().catch(() => ({}))) as Record<string, unknown>) : {};
    const assetId = body.assetId ? String(body.assetId) : undefined;
    const output = await useCase.execute({ lessonNodeId, assetId });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
