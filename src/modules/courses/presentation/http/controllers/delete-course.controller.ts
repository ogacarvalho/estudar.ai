import { NextResponse } from "next/server";
import { DeleteCourseUseCase } from "@/modules/courses/application/use-cases/delete-course.use-case";
import { PrismaCourseRepository } from "@/modules/courses/infrastructure/persistence/prisma-course.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { toDeleteCourseHttpResponse } from "@/modules/courses/presentation/http/dto/course.output";

const repository = new PrismaCourseRepository();
const useCase = new DeleteCourseUseCase(repository);

export async function deleteCourseController(courseId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(courseId);
    return NextResponse.json(toDeleteCourseHttpResponse(output));
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

