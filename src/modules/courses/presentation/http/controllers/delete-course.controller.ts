import { NextResponse } from "next/server";
import { DeleteCourseUseCase } from "@/modules/courses/application/use-cases/delete-course.use-case";
import { PrismaCourseRepository } from "@/modules/courses/infrastructure/persistence/prisma-course.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaCourseRepository();
const useCase = new DeleteCourseUseCase(repository);

export async function deleteCourseController(courseId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(courseId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

