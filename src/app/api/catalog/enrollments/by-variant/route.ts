import { getEnrollmentByVariantController } from "@/modules/catalog/presentation/http/controllers/get-enrollment-by-variant.controller";

export async function GET(request: Request) {
  return getEnrollmentByVariantController(request);
}
