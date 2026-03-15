import Link from "next/link";
import { notFound } from "next/navigation";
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

      <section className="space-y-4">
        {course.modules.map((module) => (
          <article key={module.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
            <h2 className="text-lg font-semibold text-zinc-900">
              {module.sortOrder}. {module.title}
            </h2>
            {!module.lessons.length ? (
              <p className="mt-2 text-sm text-zinc-600">Modulo sem licoes publicadas ainda.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {module.lessons.map((lesson) => (
                  <li key={lesson.id} className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
                    <p className="text-sm font-medium text-zinc-900">
                      {module.sortOrder}.{lesson.sortOrder} {lesson.title}
                    </p>
                    {lesson.markdownPreview ? (
                      <p className="mt-1 text-xs text-zinc-600">
                        {lesson.markdownPreview}
                        {lesson.markdownPreview.length >= 220 ? "..." : ""}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-zinc-500">Conteudo em geracao.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
