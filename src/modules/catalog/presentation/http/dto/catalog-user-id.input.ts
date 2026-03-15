import { validationError } from "@/shared/kernel/http-error-mapper";

const DEFAULT_USER_ID = "demo-user";

export function parseCatalogUserId(request: Request, bodyUserId?: unknown): string {
  const fromBody = String(bodyUserId ?? "").trim();
  if (fromBody) return fromBody;

  const fromHeader = request.headers.get("x-user-id")?.trim();
  if (fromHeader) return fromHeader;

  const fromQuery = new URL(request.url).searchParams.get("userId")?.trim();
  if (fromQuery) return fromQuery;

  if (DEFAULT_USER_ID) return DEFAULT_USER_ID;
  throw validationError("userId obrigatorio.");
}
