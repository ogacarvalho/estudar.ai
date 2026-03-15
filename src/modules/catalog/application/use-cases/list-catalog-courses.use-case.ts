import type { CourseLanguage, CourseLevel } from "@prisma/client";
import type { CatalogCourseListResult, CatalogRepositoryPort } from "@/modules/catalog/application/ports/catalog-repository.port";

export type ListCatalogCoursesInput = {
  q?: string;
  language?: CourseLanguage;
  level?: CourseLevel;
  category?: string;
  page?: number;
  pageSize?: number;
};

export class ListCatalogCoursesUseCase {
  constructor(private readonly repository: CatalogRepositoryPort) {}

  async execute(input: ListCatalogCoursesInput): Promise<CatalogCourseListResult> {
    const page = Math.max(1, input.page ?? 1);
    const pageSize = Math.min(60, Math.max(1, input.pageSize ?? 24));

    return this.repository.listPublishedVariants({
      q: input.q?.trim() || undefined,
      language: input.language,
      level: input.level,
      categorySlug: input.category?.trim() || undefined,
      page,
      pageSize
    });
  }
}
