import { listCatalogCoursesController } from "@/modules/catalog/presentation/http/controllers/list-catalog-courses.controller";

export async function GET(request: Request) {
  return listCatalogCoursesController(request);
}
