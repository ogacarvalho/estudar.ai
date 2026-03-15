import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogEnrollmentPanel } from "@/components/catalog/catalog-enrollment-panel";
import { GetCatalogCourseUseCase } from "@/modules/catalog/application/use-cases/get-catalog-course.use-case";
import { PrismaCatalogRepository } from "@/modules/catalog/infrastructure/persistence/prisma-catalog.repository";

const repository = new PrismaCatalogRepository();
const getCatalogCourseUseCase = new GetCatalogCourseUseCase(repository);

function languageLabel(value: "pt" | "en" | "es"): string {
  if (value === "pt") return "PT";
  if (value === "en") return "EN";
  return "ES";
}

type PageParams = {
  params: Promise<{ variantId: string }>;
};

export default async function CatalogCoursePage({ params }: PageParams) {
  const { variantId } = await params;

  let course: Awaited<ReturnType<GetCatalogCourseUseCase["execute"]>>;
  try {
    course = await getCatalogCourseUseCase.execute(variantId);
  } catch {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-[1000px] space-y-6 px-4 py-6 md:px-6">
      <header className="space-y-2">
        <Link href="/" className="text-sm text-zinc-600 hover:text-zinc-900">
          ← Voltar ao catalogo
        </Link>
        <p className="text-xs uppercase tracking-wide text-zinc-500">
          {languageLabel(course.language)} • {course.level} • {course.modules.length} modulos
        </p>
        <h1 className="text-3xl font-semibold text-zinc-900">{course.title}</h1>
        <p className="text-sm text-zinc-600">{course.description}</p>
        {course.categories.length ? (
          <p className="text-xs text-zinc-500">Categoria principal: {course.categories[0].path}</p>
        ) : null}
      </header>

      <CatalogEnrollmentPanel courseVariantId={course.variantId} modules={course.modules} />
    </main>
  );
}
