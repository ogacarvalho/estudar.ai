import type { CourseLanguage, CourseLevel } from "@prisma/client";
import { validationError } from "@/shared/kernel/http-error-mapper";

const ALLOWED_LANGUAGES: CourseLanguage[] = ["pt", "en", "es"];
const ALLOWED_LEVELS: CourseLevel[] = ["basic", "medium", "advanced"];

function parseOptionalInt(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw validationError("parametro numerico invalido.");
  }
  return parsed;
}

function parseLanguage(value: string | null): CourseLanguage | undefined {
  if (!value) return undefined;
  if (!ALLOWED_LANGUAGES.includes(value as CourseLanguage)) {
    throw validationError("language invalido.");
  }
  return value as CourseLanguage;
}

function parseLevel(value: string | null): CourseLevel | undefined {
  if (!value) return undefined;
  if (!ALLOWED_LEVELS.includes(value as CourseLevel)) {
    throw validationError("level invalido.");
  }
  return value as CourseLevel;
}

export function parseListCatalogCoursesQuery(searchParams: URLSearchParams): {
  q?: string;
  category?: string;
  language?: CourseLanguage;
  level?: CourseLevel;
  page?: number;
  pageSize?: number;
} {
  const page = parseOptionalInt(searchParams.get("page"), 1);
  const pageSize = parseOptionalInt(searchParams.get("pageSize"), 24);

  if (page < 1) throw validationError("page deve ser maior ou igual a 1.");
  if (pageSize < 1 || pageSize > 60) throw validationError("pageSize deve estar entre 1 e 60.");

  const q = searchParams.get("q")?.trim() || undefined;
  const category = searchParams.get("category")?.trim() || undefined;

  return {
    q,
    category,
    language: parseLanguage(searchParams.get("language")),
    level: parseLevel(searchParams.get("level")),
    page,
    pageSize
  };
}
