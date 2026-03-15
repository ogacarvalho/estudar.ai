"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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

export function CourseLibrary({ courses }: CourseLibraryProps) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openCourses, setOpenCourses] = useState<Record<string, boolean>>({});
  const [animatedProgress, setAnimatedProgress] = useState<Record<string, number>>(() => toProgressMap(courses));
  const [themeEnabled, setThemeEnabled] = useState(true);
  const [themeReady, setThemeReady] = useState(false);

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
    const base: Record<string, number> = {};
    courses.forEach((course) => {
      base[course.id] = 0;
    });
    setAnimatedProgress(base);

    const timeoutId = window.setTimeout(() => {
      setAnimatedProgress(toProgressMap(courses));
    }, 4000);

    return () => window.clearTimeout(timeoutId);
  }, [courses]);

  function toggleCourse(courseId: string) {
    setOpenCourses((current) => ({
      ...current,
      [courseId]: !current[courseId]
    }));
  }

  async function handleDelete(courseId: string) {
    const confirmed = window.confirm("Deseja realmente apagar este curso?");
    if (!confirmed) return;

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

  return (
    <section className="space-y-3">
      {!courses.length ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-muted shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_34px_rgba(15,23,42,0.10)]">
          Sem cursos ainda.
        </div>
      ) : (
        <div className="space-y-3">
          {courses.map((course) => (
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
                  <h3 className="truncate text-base font-semibold">{course.title}</h3>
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
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors duration-200 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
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

      <div className="rounded-xl border border-zinc-200 bg-white p-2">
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
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </section>
  );
}
