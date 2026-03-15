import { NextResponse } from "next/server";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { prisma } from "@/shared/infra/prisma/client";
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
    const latestImageJob = await prisma.catalogLessonNodeAsset.findFirst({
      where: { lessonNodeId: nodeId, type: "image" },
      orderBy: { updatedAt: "desc" },
      select: {
        status: true,
        error: true
      }
    });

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
        : null,
      imageGeneration: latestImageJob
        ? {
            status: latestImageJob.status,
            error: latestImageJob.error
          }
        : {
            status: "none",
            error: null
          }
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
