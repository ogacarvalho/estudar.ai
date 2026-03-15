import { parseResourceId } from "@/shared/validation/parse-id";

export function parseGetEnrollmentByVariantQuery(searchParams: URLSearchParams): { courseVariantId: string } {
  return {
    courseVariantId: parseResourceId(searchParams.get("courseVariantId"), "courseVariantId")
  };
}
