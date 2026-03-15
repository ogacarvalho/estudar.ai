import { validationError } from "@/shared/kernel/http-error-mapper";

function parseOptionalInt(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw validationError("parametro numerico invalido.");
  return parsed;
}

export function parseListUserEnrollmentsQuery(searchParams: URLSearchParams): {
  page?: number;
  pageSize?: number;
} {
  const page = parseOptionalInt(searchParams.get("page"), 1);
  const pageSize = parseOptionalInt(searchParams.get("pageSize"), 20);

  if (page < 1) throw validationError("page deve ser maior ou igual a 1.");
  if (pageSize < 1 || pageSize > 60) throw validationError("pageSize deve estar entre 1 e 60.");

  return { page, pageSize };
}
