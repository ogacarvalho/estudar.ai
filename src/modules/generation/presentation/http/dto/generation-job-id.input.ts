import { parseResourceId } from "@/shared/validation/parse-id";

export function parseGenerationJobIdInput(value: unknown): string {
  return parseResourceId(value, "generationJobId");
}
