import Link from "next/link";
import type { CourseLanguage, CourseLevel } from "@prisma/client";
import { CourseSidebar } from "@/components/course-sidebar";
import { prisma } from "@/shared/infra/prisma/client";
import { ListCatalogCoursesUseCase } from "@/modules/catalog/application/use-cases/list-catalog-courses.use-case";
import { PrismaCatalogRepository } from "@/modules/catalog/infrastructure/persistence/prisma-catalog.repository";

export const dynamic = "force-dynamic";

const listCatalogCoursesUseCase = new ListCatalogCoursesUseCase(new PrismaCatalogRepository());
const LEGACY_FRONT_USER_ID = process.env.LEGACY_FRONT_USER_ID || "legacy-front-user";
const COURSE_LIBRARY_FETCH_LIMIT = 500;

type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

const LANGUAGE_OPTIONS: Array<{ value: CourseLanguage; label: string }> = [
  { value: "pt", label: "PT" },
  { value: "en", label: "EN" },
  { value: "es", label: "ES" }
];

const LEVEL_OPTIONS: Array<{ value: CourseLevel; label: string }> = [
  { value: "basic", label: "Basico" },
  { value: "medium", label: "Intermediario" },
  { value: "advanced", label: "Avancado" }
];

function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

function parseOptionalPositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function isLanguage(value: string | undefined): value is CourseLanguage {
  return value === "pt" || value === "en" || value === "es";
}

function isLevel(value: string | undefined): value is CourseLevel {
  return value === "basic" || value === "medium" || value === "advanced";
}

function levelLabel(value: CourseLevel): string {
  const option = LEVEL_OPTIONS.find((item) => item.value === value);
  return option?.label || value;
}

function buildCatalogHref(params: {
  q?: string;
  language?: CourseLanguage;
  level?: CourseLevel;
  category?: string;
  page?: number;
}): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.language) search.set("language", params.language);
  if (params.level) search.set("level", params.level);
  if (params.category) search.set("category", params.category);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const queryString = search.toString();
  return queryString ? `/catalog?${queryString}` : "/catalog";
}

export default async function CatalogPage({ searchParams }: { searchParams?: PageSearchParams }) {
  const resolved = searchParams ? await searchParams : {};
  const q = readParam(resolved, "q")?.trim() || undefined;
  const category = readParam(resolved, "category")?.trim() || undefined;
  const languageRaw = readParam(resolved, "language");
  const levelRaw = readParam(resolved, "level");
  const language = isLanguage(languageRaw) ? languageRaw : undefined;
  const level = isLevel(levelRaw) ? levelRaw : undefined;
  const page = parseOptionalPositiveInt(readParam(resolved, "page"), 1);

  const [catalog, categories, variants] = await Promise.all([
    listCatalogCoursesUseCase.execute({
      q,
      language,
      level,
      category,
      page,
      pageSize: 24
    }),
    prisma.category.findMany({
      where: {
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
      select: {
        slug: true,
        name: true
      },
      orderBy: { name: "asc" },
      take: 80
    }),
    prisma.courseVariant.findMany({
      where: {
        status: "active",
        currentVersion: {
          is: {
            status: { in: ["partial", "published"] }
          }
        }
      },
      orderBy: { createdAt: "desc" },
      take: COURSE_LIBRARY_FETCH_LIMIT,
      select: {
        id: true,
        title: true,
        description: true,
        createdAt: true,
        currentVersion: {
          select: {
            generatedTitle: true,
            generatedSummary: true,
            modules: {
              select: {
                lessons: {
                  where: { status: { not: "archived" } },
                  select: {
                    id: true,
                    lessonNodes: {
                      select: {
                        content: {
                          select: { id: true }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        },
        enrollments: {
          where: { userId: LEGACY_FRONT_USER_ID },
          orderBy: { updatedAt: "desc" },
          select: {
            updatedAt: true,
            lessonProgress: {
              where: { lesson: { status: { not: "archived" } } },
              select: {
                lessonId: true,
                status: true
              }
            }
          },
          take: 1
        }
      }
    })
  ]);

  const coursesWithProgress = variants
    .map((variant) => {
      const lessons = variant.currentVersion?.modules.flatMap((module) => module.lessons) ?? [];
      const totalSteps = lessons.length;
      const lastViewedAt = variant.enrollments[0]?.updatedAt?.toISOString() || variant.createdAt.toISOString();
      const completedLessonIds = new Set(
        (variant.enrollments[0]?.lessonProgress ?? [])
          .filter((item) => item.status === "completed")
          .map((item) => item.lessonId)
      );
      const completedSteps = completedLessonIds.size;
      const progressValue = lessons.reduce((sum, lesson) => {
        if (completedLessonIds.has(lesson.id)) return sum + 1;
        const nodes = lesson.lessonNodes ?? [];
        if (!nodes.length) return sum;
        const generatedNodes = nodes.filter((node) => Boolean(node.content?.id)).length;
        return sum + generatedNodes / nodes.length;
      }, 0);
      const progressPercent = totalSteps === 0 ? 0 : Math.round((progressValue / totalSteps) * 100);

      return {
        id: variant.id,
        title: variant.currentVersion?.generatedTitle || variant.title,
        summary: variant.currentVersion?.generatedSummary || variant.description,
        orderingMode: "foundational" as const,
        scope: "medium" as const,
        createdAt: variant.createdAt.toISOString(),
        lastViewedAt,
        progress: {
          completedSteps,
          totalSteps,
          percent: progressPercent
        }
      };
    })
    .sort((a, b) => Date.parse(b.lastViewedAt) - Date.parse(a.lastViewedAt))
    .map(({ lastViewedAt: _lastViewedAt, ...course }) => course);

  const currentFilters = {
    q,
    language,
    level,
    category
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 md:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">Catalogo</p>
          <h1 className="text-3xl font-semibold text-zinc-900">Cursos disponiveis</h1>
          <p className="text-sm text-zinc-600">
            {catalog.total} curso(s) encontrado(s) para explorar por idioma, nivel e categoria.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
        >
          Criar curso
        </Link>
      </header>

      <CourseSidebar courses={coursesWithProgress} />

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.06)]">
        <form action="/catalog" method="GET" className="grid gap-3 md:grid-cols-4">
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Buscar por titulo ou descricao"
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500 md:col-span-2"
          />
          <select
            name="language"
            defaultValue={language || ""}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500"
          >
            <option value="">Idioma</option>
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            name="level"
            defaultValue={level || ""}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500"
          >
            <option value="">Nivel</option>
            {LEVEL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            name="category"
            defaultValue={category || ""}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500 md:col-span-2"
          >
            <option value="">Categoria</option>
            {categories.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2 md:col-span-2 md:justify-end">
            <Link
              href="/catalog"
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Limpar
            </Link>
            <button
              type="submit"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
            >
              Filtrar
            </button>
          </div>
        </form>
      </section>

      {!catalog.items.length ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
          Nenhum curso encontrado para os filtros informados.
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {catalog.items.map((course) => (
            <article key={course.variantId} className="rounded-2xl border border-zinc-200 bg-white p-4">
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                {course.language.toUpperCase()} • {levelLabel(course.level)}
              </p>
              <h2 className="mt-1 line-clamp-2 text-lg font-semibold text-zinc-900">{course.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm text-zinc-600">{course.description}</p>
              <p className="mt-3 text-xs text-zinc-500">
                {course.moduleCount} modulos • {course.lessonCount} licoes
              </p>
              {course.categories.length ? (
                <p className="mt-1 text-xs text-zinc-500">Categoria: {course.categories[0].name}</p>
              ) : null}
              <div className="mt-4">
                <Link
                  href={`/course/${course.variantId}`}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
                >
                  Abrir curso
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}

      <footer className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
        <p className="text-zinc-600">
          Pagina {catalog.page} de {catalog.totalPages}
        </p>
        <div className="flex items-center gap-2">
          <a
            href={
              catalog.page > 1
                ? buildCatalogHref({ ...currentFilters, page: catalog.page - 1 })
                : buildCatalogHref({ ...currentFilters, page: catalog.page })
            }
            aria-disabled={catalog.page <= 1}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              catalog.page <= 1
                ? "pointer-events-none border-zinc-200 text-zinc-400"
                : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            Anterior
          </a>
          <a
            href={
              catalog.page < catalog.totalPages
                ? buildCatalogHref({ ...currentFilters, page: catalog.page + 1 })
                : buildCatalogHref({ ...currentFilters, page: catalog.page })
            }
            aria-disabled={catalog.page >= catalog.totalPages}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              catalog.page >= catalog.totalPages
                ? "pointer-events-none border-zinc-200 text-zinc-400"
                : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            Proxima
          </a>
        </div>
      </footer>
    </main>
  );
}
