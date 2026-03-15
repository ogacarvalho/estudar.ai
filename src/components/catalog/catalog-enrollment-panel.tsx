"use client";

import { useEffect, useMemo, useState } from "react";

type LessonView = {
  id: string;
  title: string;
  sortOrder: number;
  status: "draft" | "active" | "archived";
  markdownPreview: string | null;
};

type ModuleView = {
  id: string;
  title: string;
  sortOrder: number;
  lessons: LessonView[];
};

type EnrollmentDetail = {
  id: string;
  progressPercent: number;
  lessonProgress: Array<{
    lessonId: string;
    status: "not_started" | "in_progress" | "completed";
    consumedSeconds: number;
    completedAt: string | null;
  }>;
};

type CatalogEnrollmentPanelProps = {
  courseVariantId: string;
  modules: ModuleView[];
};

function statusLabel(status: "not_started" | "in_progress" | "completed"): string {
  if (status === "completed") return "Concluida";
  if (status === "in_progress") return "Em andamento";
  return "Nao iniciada";
}

export function CatalogEnrollmentPanel({ courseVariantId, modules }: CatalogEnrollmentPanelProps) {
  const [loading, setLoading] = useState(true);
  const [actionLoadingLessonId, setActionLoadingLessonId] = useState<string | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<EnrollmentDetail | null>(null);

  const lessonStatusMap = useMemo(() => {
    const map: Record<string, "not_started" | "in_progress" | "completed"> = {};
    enrollment?.lessonProgress.forEach((item) => {
      map[item.lessonId] = item.status;
    });
    return map;
  }, [enrollment]);

  async function refreshEnrollment() {
    const response = await fetch(
      `/api/catalog/enrollments/by-variant?courseVariantId=${encodeURIComponent(courseVariantId)}`
    );
    const data = (await response.json()) as { enrollment?: EnrollmentDetail; error?: string };
    if (!response.ok) throw new Error(data.error || "Falha ao consultar matricula.");
    setEnrollment(data.enrollment || null);
  }

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);

    refreshEnrollment()
      .catch((requestError) => {
        if (!mounted) return;
        setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [courseVariantId]);

  async function handleEnroll() {
    setEnrollLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/catalog/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseVariantId })
      });
      const data = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !data.id) {
        throw new Error(data.error || "Falha ao iniciar curso.");
      }
      await refreshEnrollment();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
    } finally {
      setEnrollLoading(false);
    }
  }

  async function handleCompleteLesson(lessonId: string) {
    if (!enrollment) return;

    setActionLoadingLessonId(lessonId);
    setError(null);
    try {
      const response = await fetch(`/api/catalog/enrollments/${enrollment.id}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId,
          status: "completed"
        })
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Falha ao atualizar progresso.");
      }
      await refreshEnrollment();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
    } finally {
      setActionLoadingLessonId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-zinc-900">Progresso do usuario</p>
            <p className="text-xs text-zinc-600">
              Usuario atual: <code>demo-user</code>
            </p>
          </div>
          {loading ? (
            <span className="text-xs text-zinc-500">Carregando...</span>
          ) : enrollment ? (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              {enrollment.progressPercent}% concluido
            </span>
          ) : (
            <button
              type="button"
              onClick={handleEnroll}
              disabled={enrollLoading}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:opacity-60"
            >
              {enrollLoading ? "Iniciando..." : "Iniciar curso"}
            </button>
          )}
        </div>
      </div>

      {modules.map((module) => (
        <article key={module.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
          <h2 className="text-lg font-semibold text-zinc-900">
            {module.sortOrder}. {module.title}
          </h2>
          {!module.lessons.length ? (
            <p className="mt-2 text-sm text-zinc-600">Modulo sem licoes publicadas ainda.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {module.lessons.map((lesson) => {
                const status = lessonStatusMap[lesson.id] || "not_started";
                return (
                  <li key={lesson.id} className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-zinc-900">
                          {module.sortOrder}.{lesson.sortOrder} {lesson.title}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">Status: {statusLabel(status)}</p>
                        {lesson.markdownPreview ? (
                          <p className="mt-2 text-xs text-zinc-600">
                            {lesson.markdownPreview}
                            {lesson.markdownPreview.length >= 220 ? "..." : ""}
                          </p>
                        ) : (
                          <p className="mt-2 text-xs text-zinc-500">Conteudo em geracao.</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCompleteLesson(lesson.id)}
                        disabled={!enrollment || actionLoadingLessonId === lesson.id || status === "completed"}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:opacity-60"
                      >
                        {actionLoadingLessonId === lesson.id ? "Salvando..." : status === "completed" ? "Concluida" : "Concluir"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      ))}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </section>
  );
}
