import { NextResponse } from "next/server";
import { UpdateUserLessonProgressUseCase } from "@/modules/catalog/application/use-cases/update-user-lesson-progress.use-case";
import { PrismaEnrollmentRepository } from "@/modules/catalog/infrastructure/persistence/prisma-enrollment.repository";
import { parseCatalogUserId } from "@/modules/catalog/presentation/http/dto/catalog-user-id.input";
import { parseUpdateLessonProgressInput } from "@/modules/catalog/presentation/http/dto/update-lesson-progress.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaEnrollmentRepository();
const useCase = new UpdateUserLessonProgressUseCase(repository);

export async function updateLessonProgressController(
  request: Request,
  params: { enrollmentId: string }
): Promise<NextResponse> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parseUpdateLessonProgressInput(body);
    const userId = parseCatalogUserId(request, input.userId);
    const output = await useCase.execute({
      enrollmentId: params.enrollmentId,
      userId,
      lessonId: input.lessonId,
      status: input.status,
      consumedSeconds: input.consumedSeconds
    });
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
