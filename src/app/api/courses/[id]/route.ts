import { deleteCourseController } from "@/modules/courses/presentation/http/controllers/delete-course.controller";
import { getCourseController } from "@/modules/courses/presentation/http/controllers/get-course.controller";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return getCourseController(id);
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return deleteCourseController(id);
}
