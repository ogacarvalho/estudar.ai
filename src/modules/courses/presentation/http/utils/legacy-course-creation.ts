import { AppError } from "@/shared/kernel/app-error";

function parseBooleanEnv(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return undefined;
}

export function isLegacyCourseCreationEnabled(): boolean {
  const explicit = parseBooleanEnv(process.env.LEGACY_COURSE_CREATION_ENABLED);
  if (explicit !== undefined) return explicit;

  const catalogMode = process.env.CATALOG_MODE_ENABLED === "1";
  return !catalogMode;
}

export function assertLegacyCourseCreationEnabled(): void {
  if (isLegacyCourseCreationEnabled()) return;

  throw new AppError({
    code: "FORBIDDEN",
    statusCode: 403,
    message:
      "Fluxo legado de criacao de curso desativado. Utilize o catalogo (seed/batch outline + publicacao) para novas ofertas."
  });
}

