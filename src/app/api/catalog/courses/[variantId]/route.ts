import { getCatalogCourseController } from "@/modules/catalog/presentation/http/controllers/get-catalog-course.controller";

type Params = { params: Promise<{ variantId: string }> };

export async function GET(request: Request, { params }: Params) {
  const resolved = await params;
  return getCatalogCourseController(request, { variantId: resolved.variantId });
}
