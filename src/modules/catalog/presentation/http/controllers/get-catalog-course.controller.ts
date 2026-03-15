import { NextResponse } from "next/server";
import { GetCatalogCourseUseCase } from "@/modules/catalog/application/use-cases/get-catalog-course.use-case";
import { PrismaCatalogRepository } from "@/modules/catalog/infrastructure/persistence/prisma-catalog.repository";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaCatalogRepository();
const useCase = new GetCatalogCourseUseCase(repository);

export async function getCatalogCourseController(
  _request: Request,
  params: { variantId: string }
): Promise<NextResponse> {
  try {
    const output = await useCase.execute(params.variantId);
    return NextResponse.json(output);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
