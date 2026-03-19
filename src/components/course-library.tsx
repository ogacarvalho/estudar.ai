"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BACKGROUND_THEME_EVENT,
  BACKGROUND_THEME_STORAGE_KEY,
  readBackgroundThemeEnabled,
  writeBackgroundThemeEnabled
} from "@/lib/background-theme";

type CourseItem = {
  id: string;
  title: string;
  summary: string;
  orderingMode: "foundational" | "market";
  scope: "small" | "medium" | "large";
  createdAt: string;
  progress: {
    completedSteps: number;
    totalSteps: number;
    percent: number;
  };
};

type CourseLibraryProps = {
  courses: CourseItem[];
};

function toProgressMap(courses: CourseItem[]): Record<string, number> {
  const map: Record<string, number> = {};
  courses.forEach((course) => {
    map[course.id] = course.progress.percent;
  });
  return map;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function CourseLibrary({ courses }: CourseLibraryProps) {
  const router = useRouter();
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const listContentRef = useRef<HTMLDivElement | null>(null);
  const elasticCurrentRef = useRef(0);
  const elasticTargetRef = useRef(0);
  const elasticRafRef = useRef<number | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [openCourses, setOpenCourses] = useState<Record<string, boolean>>({});
  const [animatedProgress, setAnimatedProgress] = useState<Record<string, number>>(() => toProgressMap(courses));
  const [themeEnabled, setThemeEnabled] = useState(true);
  const [themeReady, setThemeReady] = useState(false);
  const normalizedQuery = normalizeSearch(searchQuery);
  const filteredCourses = normalizedQuery
    ? courses.filter((course) => normalizeSearch(course.title).includes(normalizedQuery))
    : courses;

  useEffect(() => {
    setThemeEnabled(readBackgroundThemeEnabled());
    setThemeReady(true);

    function handleStorage(event: StorageEvent) {
      if (event.key === BACKGROUND_THEME_STORAGE_KEY) {
        setThemeEnabled(event.newValue !== "0");
      }
    }

    function handleThemeEvent(event: Event) {
      const custom = event as CustomEvent<{ enabled?: boolean }>;
      setThemeEnabled(custom.detail?.enabled !== false);
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener(BACKGROUND_THEME_EVENT, handleThemeEvent as EventListener);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(BACKGROUND_THEME_EVENT, handleThemeEvent as EventListener);
    };
  }, []);

  useEffect(() => {
    setAnimatedProgress(toProgressMap(courses));
  }, [courses]);

  useEffect(() => {
    return () => {
      if (elasticRafRef.current !== null) {
        cancelAnimationFrame(elasticRafRef.current);
      }
    };
  }, []);

  function animateElastic(content: HTMLDivElement) {
    const current = elasticCurrentRef.current;
    const target = elasticTargetRef.current;
    const next = current + (target - current) * 0.22;

    elasticCurrentRef.current = next;
    elasticTargetRef.current *= 0.86;
    content.style.transform = `translateY(${next}px)`;

    const settled = Math.abs(next) < 0.15 && Math.abs(elasticTargetRef.current) < 0.15;
    if (settled) {
      elasticCurrentRef.current = 0;
      elasticTargetRef.current = 0;
      content.style.transform = "translateY(0px)";
      elasticRafRef.current = null;
      return;
    }

    elasticRafRef.current = requestAnimationFrame(() => animateElastic(content));
  }

  function toggleCourse(courseId: string) {
    setOpenCourses((current) => ({
      ...current,
      [courseId]: !current[courseId]
    }));
  }

  async function handleDelete(courseId: string) {
    setDeletingId(courseId);
    setError(null);

    try {
      const response = await fetch(`/api/courses/${courseId}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao apagar curso.");
      }

      router.refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Erro inesperado.");
    } finally {
      setDeletingId(null);
    }
  }

  function handleElasticWheel(event: React.WheelEvent<HTMLDivElement>) {
    const element = scrollAreaRef.current;
    const content = listContentRef.current;
    if (!element) return;
    if (!content) return;

    const atTop = element.scrollTop <= 0;
    const atBottom = element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
    const pullingDownAtTop = event.deltaY < 0 && atTop;
    const pullingUpAtBottom = event.deltaY > 0 && atBottom;

    if (!pullingDownAtTop && !pullingUpAtBottom) return;

    event.preventDefault();

    elasticTargetRef.current = Math.max(-30, Math.min(30, elasticTargetRef.current - event.deltaY * 0.16));

    if (elasticRafRef.current === null) {
      elasticRafRef.current = requestAnimationFrame(() => animateElastic(content));
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 pb-2">
      <div className="rounded-xl border border-zinc-200 bg-white p-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Buscar curso por titulo..."
          className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-emerald-500"
          aria-label="Buscar curso por titulo"
        />
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 bg-gradient-to-b from-white via-white/85 to-transparent" />
        <div
          ref={scrollAreaRef}
          onWheel={handleElasticWheel}
          className="h-full overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {!courses.length ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-muted shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_34px_rgba(15,23,42,0.10)]">
              Sem cursos ainda.
            </div>
          ) : !filteredCourses.length ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-muted shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_34px_rgba(15,23,42,0.10)]">
              Nenhum curso encontrado para essa busca.
            </div>
          ) : (
            <div
              ref={listContentRef}
              className="space-y-3 pb-8 pt-5"
              style={{ willChange: "transform" }}
            >
              {filteredCourses.map((course) => (
                <article
                  key={course.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.12)]"
                >
                  <button
                    type="button"
                    onClick={() => toggleCourse(course.id)}
                    className="flex w-full items-start justify-between gap-4 text-left"
                    aria-expanded={Boolean(openCourses[course.id])}
                  >
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold" title={course.title}>
                        {course.title}
                      </h3>
                      <p className="mt-2 text-xs text-zinc-600">
                        {animatedProgress[course.id] ?? 0}% • {course.progress.completedSteps}/{course.progress.totalSteps}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-[width] duration-[1400ms] ease-out"
                          style={{ width: `${animatedProgress[course.id] ?? 0}%` }}
                        />
                      </div>
                    </div>
                    <span
                      className={`text-sm font-semibold text-zinc-500 transition-transform duration-300 ${
                        openCourses[course.id] ? "rotate-90" : ""
                      }`}
                    >
                      ›
                    </span>
                  </button>

                  <div
                    className={`grid overflow-hidden transition-all duration-300 ease-out ${
                      openCourses[course.id] ? "mt-3 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <p className="text-sm text-muted">{course.summary}</p>
                      <div className="mt-3 flex shrink-0 items-center gap-2">
                        <Link
                          href={`/course/${course.id}`}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors duration-200 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
                        >
                          Abrir
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(course.id)}
                          disabled={deletingId === course.id}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          {deletingId === course.id ? "Apagando..." : "Apagar"}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white via-white/85 to-transparent" />
      </div>

      <div className="mb-2 rounded-xl border border-zinc-200 bg-white p-2 shadow-[0_-6px_18px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Tema de fundo</p>
          <button
            type="button"
            role="switch"
            aria-checked={themeEnabled}
            disabled={!themeReady}
            onClick={() => {
              const next = !themeEnabled;
              setThemeEnabled(next);
              writeBackgroundThemeEnabled(next);
            }}
            className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors duration-200 ${
              themeEnabled ? "bg-emerald-500" : "bg-zinc-300"
            } ${themeReady ? "opacity-100" : "opacity-0"} disabled:cursor-default`}
          >
            <span
              className={`h-5 w-5 rounded-full bg-white shadow-sm ${themeReady ? "transition-transform duration-200" : ""} ${
                themeEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
        <form action="/api/auth/logout" method="POST" className="mt-2">
          <button
            type="submit"
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
          >
            Sair
          </button>
        </form>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </section>
  );
}
