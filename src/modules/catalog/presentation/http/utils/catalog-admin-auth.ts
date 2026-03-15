import { validationError } from "@/shared/kernel/http-error-mapper";

export function assertCatalogAdminToken(request: Request): void {
  const configured = process.env.CATALOG_ADMIN_TOKEN?.trim();
  if (!configured) {
    throw validationError("CATALOG_ADMIN_TOKEN nao configurado.");
  }

  const incoming = request.headers.get("x-admin-token")?.trim();
  if (!incoming || incoming !== configured) {
    throw validationError("Token administrativo invalido.");
  }
}
