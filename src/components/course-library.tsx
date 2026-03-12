"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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

export function CourseLibrary({ courses }: { courses: CourseItem[] }) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Cursos</p>
        <span className="text-xs text-muted">{courses.length}</span>
      </div>

      {!courses.length ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-muted shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
          Sem cursos ainda.
        </div>
      ) : (
        <div className="space-y-3">
          {courses.map((course) => (
            <article
              key={course.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_10px_30px_rgba(15,23,42,0.06)]"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold">{course.title}</h3>
                  <p className="mt-2 text-xs text-zinc-600">
                    {course.progress.percent}% • {course.progress.completedSteps}/{course.progress.totalSteps}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/course/${course.id}`}
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:border-zinc-300 hover:bg-zinc-50"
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
            </article>
          ))}
        </div>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </section>
  );
}
