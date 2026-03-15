import { NextResponse } from "next/server";
import { CreateCourseUseCase } from "@/modules/courses/application/use-cases/create-course.use-case";
import { parseCreateCourseInput } from "@/modules/courses/presentation/http/dto/create-course.input";
import { toCreateCourseHttpResponse } from "@/modules/courses/presentation/http/dto/course.output";
import { assertLegacyCourseCreationEnabled } from "@/modules/courses/presentation/http/utils/legacy-course-creation";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const useCase = new CreateCourseUseCase();

export async function createCourseController(request: Request): Promise<NextResponse> {
  try {
    assertLegacyCourseCreationEnabled();
    const body = await request.json().catch(() => ({}));
    const input = parseCreateCourseInput(body);
    const output = await useCase.execute(input);
    return NextResponse.json(toCreateCourseHttpResponse(output), { status: 201 });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
