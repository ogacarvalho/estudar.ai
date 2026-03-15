import type { CatalogCourseDetail, CatalogRepositoryPort } from "@/modules/catalog/application/ports/catalog-repository.port";
import { AppError } from "@/shared/kernel/app-error";

export class GetCatalogCourseUseCase {
  constructor(private readonly repository: CatalogRepositoryPort) {}

  async execute(variantId: string): Promise<CatalogCourseDetail> {
    const value = variantId.trim();
    if (!value) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "variantId obrigatorio.",
        statusCode: 400
      });
    }

    const course = await this.repository.getPublishedVariantById(value);
    if (!course) {
      throw new AppError({
        code: "NOT_FOUND",
        message: "Curso de catalogo nao encontrado.",
        statusCode: 404
      });
    }

    return course;
  }
}
