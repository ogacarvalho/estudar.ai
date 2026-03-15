import { NextResponse } from "next/server";
import { PrismaLearningRepository } from "@/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaLearningRepository();

export async function getStepLessonNodesController(stepId: string): Promise<NextResponse> {
  try {
    const lessonNodes = await repository.listLessonNodesByStepId(stepId);
    return NextResponse.json({ lessonNodes });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
