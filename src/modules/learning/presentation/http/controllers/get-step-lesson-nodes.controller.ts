import { NextResponse } from "next/server";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import type { LessonContent } from "@/lib/types/lesson";

const repository = new PrismaLearningRepository();

export async function getStepLessonNodesController(stepId: string): Promise<NextResponse> {
  try {
    const lessonNodes = await repository.listLessonNodesByStepId(stepId);

    return NextResponse.json({
      lessonNodes: lessonNodes.map((node) => ({
        id: node.id,
        title: node.title,
        objective: node.objective,
        order: node.order,
        depth: node.depth,
        expectedConcepts: node.expectedConcepts,
        content: node.content
          ? {
              id: node.content.id,
              contentJson: node.content.contentJson as LessonContent | null,
              contentRaw: node.content.contentRaw,
              version: node.content.version,
              generatedAt: node.content.generatedAt
            }
          : null,
        imageAsset: null
      }))
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
