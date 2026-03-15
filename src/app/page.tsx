import { CourseLibrary } from "@/components/course-library";
import { CourseSidebar } from "@/components/course-sidebar";
import { NewCourseInput } from "@/components/new-course-input";
import { prisma } from "@/lib/db/prisma";
import { ListCatalogCoursesUseCase } from "@/modules/catalog/application/use-cases/list-catalog-courses.use-case";
import { PrismaCatalogRepository } from "@/modules/catalog/infrastructure/persistence/prisma-catalog.repository";
import { calculateProgress } from "@/modules/learning/domain/policies/progress.policy";

export const dynamic = "force-dynamic";

type HomePageSearchParams = Promise<Record<string, string | string[] | undefined>>;

const catalogRepository = new PrismaCatalogRepository();
const listCatalogCoursesUseCase = new ListCatalogCoursesUseCase(catalogRepository);

function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

function parsePage(value: string | undefined): number {
  const parsed = Number(value || "1");
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

function buildCatalogPageHref(
  params: Record<string, string | string[] | undefined>,
  page: number
): string {
  const query = new URLSearchParams();
  const q = readParam(params, "q");
  const language = readParam(params, "language");
  const level = readParam(params, "level");
  const category = readParam(params, "category");
  const userId = readParam(params, "userId");

  if (q) query.set("q", q);
  if (language) query.set("language", language);
  if (level) query.set("level", level);
  if (category) query.set("category", category);
  if (userId) query.set("userId", userId);
  query.set("page", String(page));

  return `/?${query.toString()}`;
}

function languageLabel(value: "pt" | "en" | "es"): string {
  if (value === "pt") return "PT";
  if (value === "en") return "EN";
  return "ES";
}

export default async function HomePage({ searchParams }: { searchParams?: HomePageSearchParams }) {
  const catalogModeEnabled = process.env.CATALOG_MODE_ENABLED === "1";
  const resolvedSearchParams = searchParams ? await searchParams : {};

  if (catalogModeEnabled) {
    const page = parsePage(readParam(resolvedSearchParams, "page"));
    const q = readParam(resolvedSearchParams, "q");
    const language = readParam(resolvedSearchParams, "language");
    const level = readParam(resolvedSearchParams, "level");
    const category = readParam(resolvedSearchParams, "category");
    const userId = readParam(resolvedSearchParams, "userId") || "demo-user";

    const catalog = await listCatalogCoursesUseCase.execute({
      q,
      category,
      language: language === "pt" || language === "en" || language === "es" ? language : undefined,
      level:
        level === "basic" || level === "medium" || level === "advanced"
          ? level
          : undefined,
      page,
      pageSize: 24
    });

    const categoryOptions = await prisma.category.findMany({
      where: {
        OR: [
          {
            familyLinks: {
              some: {
                family: {
                  variants: {
                    some: {
                      status: "active",
                      currentVersion: {
                        is: {
                          status: { in: ["partial", "published"] }
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          {
            primaryFamilies: {
              some: {
                variants: {
                  some: {
                    status: "active",
                    currentVersion: {
                      is: {
                        status: { in: ["partial", "published"] }
                      }
                    }
                  }
                }
              }
            }
          }
        ]
      },
      select: {
        slug: true,
        path: true
      },
      orderBy: { path: "asc" }
    });

    const enrollmentRows = await prisma.userCourseEnrollment.findMany({
      where: {
        userId,
        courseVariantId: { in: catalog.items.map((item) => item.variantId) }
      },
      select: {
        courseVariantId: true,
        progressPercent: true,
        lastLessonId: true
      }
    });
    const enrollmentMap = new Map(enrollmentRows.map((row) => [row.courseVariantId, row]));
    const enrolledCount = enrollmentRows.length;
    const avgProgressPercent =
      enrolledCount === 0
        ? 0
        : Math.round(enrollmentRows.reduce((sum, row) => sum + row.progressPercent, 0) / enrolledCount);

    return (
      <main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 md:px-6">
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">Catalogo IA</p>
          <h1 className="text-3xl font-semibold text-zinc-900">Cursos publicados</h1>
          <p className="text-sm text-zinc-600">
            Explore cursos por idioma, nivel e categoria. Total encontrado: {catalog.total}.
          </p>
          <p className="text-xs text-zinc-500">
            Usuario: <code>{userId}</code> • Cursos em progresso: {enrolledCount} • Progresso medio: {avgProgressPercent}%
          </p>
          <p className="text-xs">
            <a href="/catalog/admin" className="text-zinc-600 hover:text-zinc-900">
              Abrir painel admin do catalogo
            </a>
            {" · "}
            <a href={`/catalog/me?userId=${encodeURIComponent(userId)}`} className="text-zinc-600 hover:text-zinc-900">
              Ver meus estudos
            </a>
          </p>
        </header>

        <form method="get" className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-4 md:grid-cols-5">
          <input
            type="text"
            name="q"
            defaultValue={q || ""}
            placeholder="Buscar por titulo ou descricao"
            className="rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none ring-emerald-500 focus:ring-2 md:col-span-2"
          />
          <select
            name="language"
            defaultValue={language || ""}
            className="rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none ring-emerald-500 focus:ring-2"
          >
            <option value="">Idioma (todos)</option>
            <option value="pt">PT</option>
            <option value="en">EN</option>
            <option value="es">ES</option>
          </select>
          <select
            name="level"
            defaultValue={level || ""}
            className="rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none ring-emerald-500 focus:ring-2"
          >
            <option value="">Nivel (todos)</option>
            <option value="basic">Basic</option>
            <option value="medium">Medium</option>
            <option value="advanced">Advanced</option>
          </select>
          <select
            name="category"
            defaultValue={category || ""}
            className="rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none ring-emerald-500 focus:ring-2"
          >
            <option value="">Categoria (todas)</option>
            {categoryOptions.map((option) => (
              <option key={option.slug} value={option.slug}>
                {option.path}
              </option>
            ))}
          </select>
          <input type="hidden" name="userId" value={userId} />
          <button
            type="submit"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white md:col-start-5"
          >
            Filtrar
          </button>
        </form>

        {!catalog.items.length ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
            Nenhum curso publicado encontrado para os filtros atuais.
          </div>
        ) : (
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {catalog.items.map((course) => (
              <article key={course.variantId} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
                {enrollmentMap.get(course.variantId) ? (
                  <p className="mb-2 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    Em andamento • {enrollmentMap.get(course.variantId)?.progressPercent || 0}%
                  </p>
                ) : null}
                <p className="text-xs uppercase tracking-wide text-zinc-500">
                  {languageLabel(course.language)} • {course.level}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-zinc-900">{course.title}</h2>
                <p className="mt-2 line-clamp-3 text-sm text-zinc-600">{course.description}</p>
                <p className="mt-3 text-xs text-zinc-500">
                  {course.moduleCount} modulos • {course.lessonCount} licoes
                </p>
                {course.categories.length ? (
                  <p className="mt-2 text-xs text-zinc-500">Categoria: {course.categories[0].path}</p>
                ) : null}
                <div className="mt-4">
                  {enrollmentMap.get(course.variantId)?.lastLessonId ? (
                    <a
                      href={`/catalog/${course.variantId}#lesson-${enrollmentMap.get(course.variantId)?.lastLessonId}`}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
                    >
                      Continuar de onde parei
                    </a>
                  ) : (
                    <a
                      href={`/catalog/${course.variantId}`}
                      className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
                    >
                      Abrir curso
                    </a>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}

        <nav className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm">
          <span className="text-zinc-600">
            Pagina {catalog.page} de {catalog.totalPages}
          </span>
          <div className="flex items-center gap-2">
            {catalog.page > 1 ? (
              <a
                href={buildCatalogPageHref(resolvedSearchParams, catalog.page - 1)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-zinc-700 hover:bg-zinc-50"
              >
                Anterior
              </a>
            ) : (
              <span className="rounded-lg border border-zinc-200 px-3 py-1.5 text-zinc-300">Anterior</span>
            )}
            {catalog.page < catalog.totalPages ? (
              <a
                href={buildCatalogPageHref(resolvedSearchParams, catalog.page + 1)}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-zinc-700 hover:bg-zinc-50"
              >
                Proxima
              </a>
            ) : (
              <span className="rounded-lg border border-zinc-200 px-3 py-1.5 text-zinc-300">Proxima</span>
            )}
          </div>
        </nav>
      </main>
    );
  }

  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      phases: {
        include: {
          steps: {
            select: {
              isCompleted: true,
              lessonNodes: {
                select: {
                  content: {
                    select: { contentJson: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  const coursesWithProgress = courses.map((course) => ({
    id: course.id,
    title: course.title,
    summary: course.summary,
    orderingMode: course.orderingMode,
    scope: course.scope,
    createdAt: course.createdAt.toISOString(),
    progress: calculateProgress(course.phases)
  }));

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 lg:min-h-[calc(100vh-4rem)]">
      <div className="lg:hidden">
        <details className="rounded-2xl border border-zinc-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)]">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold">Meus cursos</summary>
          <div className="border-t border-zinc-100 p-4">
            <CourseLibrary courses={coursesWithProgress} />
          </div>
        </details>
      </div>

      <CourseSidebar courses={coursesWithProgress} />

      <section className="mx-auto w-full max-w-3xl lg:flex lg:min-h-[calc(100vh-4rem)] lg:flex-col lg:justify-center">
        <NewCourseInput />
      </section>
    </div>
  );
}
