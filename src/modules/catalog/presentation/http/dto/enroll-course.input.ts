import { parseResourceId } from "@/shared/validation/parse-id";
import { validationError } from "@/shared/kernel/http-error-mapper";

export function parseEnrollCourseInput(body: unknown): {
  courseVariantId: string;
  userId?: string;
} {
  if (!body || typeof body !== "object") {
    throw validationError("payload invalido.");
  }

  const payload = body as Record<string, unknown>;
  return {
    courseVariantId: parseResourceId(payload.courseVariantId, "courseVariantId"),
    userId: String(payload.userId ?? "").trim() || undefined
  };
}
