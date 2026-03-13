import { createCourseController } from "@/modules/courses/presentation/http/controllers/create-course.controller";

export async function POST(request: Request) {
  return createCourseController(request);
}
