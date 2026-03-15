import { NextResponse } from "next/server";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "@/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { LEARNING_ERROR_CODES } from "@/modules/learning/domain/errors/learning-error-codes";
import { AppError } from "@/shared/kernel/app-error";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import type { LessonContent } from "@/lib/types/lesson";

const repository = new PrismaLearningRepository();
const assetRepository = new PrismaLessonAssetRepository();

export async function getLessonNodeContentController(nodeId: string): Promise<NextResponse> {
  try {
    const node = await repository.findLessonNodeForContent(nodeId);
    if (!node) {
      throw new AppError({
        code: LEARNING_ERROR_CODES.LESSON_NODE_NOT_FOUND,
        statusCode: 404,
        message: "Subetapa nao encontrada."
      });
    }

    const asset = await assetRepository.findLatestSucceededByLessonNodeId(node.id);

    return NextResponse.json({
      content: node.content
        ? {
            id: node.content.id,
            lessonNodeId: node.id,
            contentJson: node.content.contentJson as LessonContent,
            contentRaw: node.content.contentRaw,
            version: node.content.version,
            generatedAt: node.content.generatedAt
          }
        : null,
      imageAsset: asset?.url
        ? {
            id: asset.id,
            kind: asset.kind,
            url: asset.url,
            altText: asset.altText,
            caption: asset.caption,
            width: asset.width,
            height: asset.height
          }
        : null
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
