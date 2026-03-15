import { NextResponse } from "next/server";
import { ListCatalogCoursesUseCase } from "@/modules/catalog/application/use-cases/list-catalog-courses.use-case";
import { PrismaCatalogRepository } from "@/modules/catalog/infrastructure/persistence/prisma-catalog.repository";
import { parseListCatalogCoursesQuery } from "@/modules/catalog/presentation/http/dto/list-catalog-courses.query";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaCatalogRepository();
const useCase = new ListCatalogCoursesUseCase(repository);

export async function listCatalogCoursesController(request: Request): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const input = parseListCatalogCoursesQuery(searchParams);
    const output = await useCase.execute(input);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
