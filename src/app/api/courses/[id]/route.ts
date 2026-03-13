import { deleteCourseController } from "@/modules/courses/presentation/http/controllers/delete-course.controller";
import { getCourseController } from "@/modules/courses/presentation/http/controllers/get-course.controller";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const courseId = parseResourceId(id, "courseId");
    return getCourseController(courseId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const courseId = parseResourceId(id, "courseId");
    return deleteCourseController(courseId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
