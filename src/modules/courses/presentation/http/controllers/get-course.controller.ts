import { NextResponse } from "next/server";
import { GetCourseUseCase } from "@/modules/courses/application/use-cases/get-course.use-case";
import { PrismaCourseRepository } from "@/modules/courses/infrastructure/persistence/prisma-course.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaCourseRepository();
const useCase = new GetCourseUseCase(repository);

export async function getCourseController(courseId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(courseId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

