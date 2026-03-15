import { buildPhaseReadinessReport } from "@/modules/catalog/application/services/phase-readiness-report";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function GET(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const report = await buildPhaseReadinessReport();
    return Response.json(report);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
