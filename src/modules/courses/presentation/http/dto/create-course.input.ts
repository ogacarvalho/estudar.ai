import { parseGenerateCourseInput } from "@/lib/validation/course";
import type { GenerateCourseInput } from "@/lib/types/course";
import { validationError } from "@/shared/kernel/http-error-mapper";

export function parseCreateCourseInput(body: unknown): GenerateCourseInput {
  try {
    return parseGenerateCourseInput(body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Payload invalido.";
    throw validationError(message);
  }
}

