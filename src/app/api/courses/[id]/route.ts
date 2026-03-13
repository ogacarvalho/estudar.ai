import { deleteCourseController } from "@/modules/courses/presentation/http/controllers/delete-course.controller";
import { getCourseController } from "@/modules/courses/presentation/http/controllers/get-course.controller";
import { parseCourseIdInput } from "@/modules/courses/presentation/http/dto/course-id.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const courseId = parseCourseIdInput(id);
    return getCourseController(courseId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const courseId = parseCourseIdInput(id);
    return deleteCourseController(courseId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
