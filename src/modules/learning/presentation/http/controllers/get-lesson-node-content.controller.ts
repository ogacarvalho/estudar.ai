import { NextResponse } from "next/server";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();
const assetRepository = new PrismaLessonAssetRepository();

export async function getLessonNodeContentController(nodeId: string): Promise<NextResponse> {
  try {
    const node = await repository.findLessonNodeForContent(nodeId);
    if (!node) {
      return NextResponse.json({ error: "Subetapa nao encontrada." }, { status: 404 });
    }

    const imageAsset = await assetRepository.findLatestSucceededByLessonNodeId(nodeId);

    return NextResponse.json({
      content: node.content,
      imageAsset: imageAsset?.url
        ? {
            id: imageAsset.id,
            kind: imageAsset.kind,
            url: imageAsset.url,
            altText: imageAsset.altText,
            caption: imageAsset.caption,
            width: imageAsset.width,
            height: imageAsset.height
          }
        : null
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
