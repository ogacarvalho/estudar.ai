import { parseResourceId } from "@/shared/validation/parse-id";

export function parseCourseIdInput(value: unknown): string {
  return parseResourceId(value, "courseId");
}

