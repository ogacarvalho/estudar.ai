import { enrollCourseController } from "@/modules/catalog/presentation/http/controllers/enroll-course.controller";
import { listUserEnrollmentsController } from "@/modules/catalog/presentation/http/controllers/list-user-enrollments.controller";

export async function GET(request: Request) {
  return listUserEnrollmentsController(request);
}

export async function POST(request: Request) {
  return enrollCourseController(request);
}
