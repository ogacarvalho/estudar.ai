import { NextResponse } from "next/server";
import { GenerateLessonAssetsUseCase } from "@/modules/learning/application/use-cases/generate-lesson-assets.use-case";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { OpenAIImageProvider } from "@/modules/learning/infrastructure/providers/openai-image.provider";
import { createAssetStorage } from "@/modules/learning/infrastructure/storage/create-asset-storage";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLessonAssetRepository();
const provider = new OpenAIImageProvider();
const storage = createAssetStorage();
const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);

export async function generateLessonAssetsController(nodeId: string, request: Request): Promise<NextResponse> {
  try {
    const payload = (await request.json().catch(() => ({}))) as { assetId?: string };
    const output = await useCase.execute({ lessonNodeId: nodeId, assetId: payload.assetId });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
