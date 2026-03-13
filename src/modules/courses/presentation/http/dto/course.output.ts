import type { CreateCourseOutput } from "@/modules/courses/application/use-cases/create-course.use-case";

export function toCreateCourseHttpResponse(output: CreateCourseOutput): CreateCourseOutput {
  return output;
}

export function toGetCourseHttpResponse<T extends { course: unknown }>(output: T): T {
  return output;
}

export function toDeleteCourseHttpResponse<T extends { ok: boolean }>(output: T): T {
  return output;
}

