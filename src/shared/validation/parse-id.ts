import { validationError } from "@/shared/kernel/http-error-mapper";

export function parseResourceId(value: unknown, fieldName = "id"): string {
  const id = String(value ?? "").trim();
  if (!id) {
    throw validationError(`${fieldName} invalido.`);
  }
  return id;
}

