"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type LessonView = {
  id: string;
  title: string;
  sortOrder: number;
  status: "draft" | "active" | "archived";
  markdownPreview: string | null;
  ttsStatus: "idle" | "running" | "succeeded" | "failed" | null;
  audioUrl: string | null;
  pdfUrl: string | null;
  epubUrl: string | null;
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
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [actionLoadingLessonId, setActionLoadingLessonId] = useState<string | null>(null);
  const [generationLoadingLessonId, setGenerationLoadingLessonId] = useState<string | null>(null);
  const [ttsLoadingLessonId, setTtsLoadingLessonId] = useState<string | null>(null);
  const [exportLoadingKey, setExportLoadingKey] = useState<string | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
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

  async function waitForJobToFinish(jobId: string): Promise<"succeeded" | "failed"> {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
      const data = (await response.json()) as { job?: { status?: string } };

      if (response.ok) {
        const status = data.job?.status;
        if (status === "succeeded") return "succeeded";
        if (status === "failed" || status === "canceled") return "failed";
      }

      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    return "failed";
  }

  async function handleGenerateLessonContent(lessonId: string) {
    setGenerationLoadingLessonId(lessonId);
    setError(null);
    setInfo(null);
    try {
      const response = await fetch(`/api/catalog/lessons/${lessonId}/generate-content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prefetchNext: true,
          prefetchCount: 1
        })
      });
      const data = (await response.json()) as {
        status?: string;
        job?: { id: string };
        prefetchScheduled?: number;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao enfileirar geracao da licao.");
      }

      if (data.status === "already_generated") {
        router.refresh();
        return;
      }

      const jobId = data.job?.id;
      if (!jobId) {
        throw new Error("Job de geracao nao retornado.");
      }

      if ((data.prefetchScheduled || 0) > 0) {
        setInfo(`Prefetch agendado para ${data.prefetchScheduled} licao(oes) seguinte(s).`);
      }

      const status = await waitForJobToFinish(jobId);
      if (status !== "succeeded") {
        throw new Error("Falha na geracao do conteudo da licao.");
      }

      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
    } finally {
      setGenerationLoadingLessonId(null);
    }
  }

  async function handleGenerateTts(lessonId: string) {
    setTtsLoadingLessonId(lessonId);
    setError(null);
    setInfo(null);
    try {
      const response = await fetch(`/api/catalog/lessons/${lessonId}/generate-tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const data = (await response.json()) as {
        status?: string;
        audioUrl?: string | null;
        job?: { id: string };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao enfileirar geracao de audio.");
      }

      if (data.status === "already_generated") {
        setInfo("Audio ja estava gerado para esta licao.");
        router.refresh();
        return;
      }

      const jobId = data.job?.id;
      if (!jobId) {
        throw new Error("Job de audio nao retornado.");
      }

      const status = await waitForJobToFinish(jobId);
      if (status !== "succeeded") {
        throw new Error("Falha na geracao de audio da licao.");
      }

      setInfo("Audio da licao gerado com sucesso.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
    } finally {
      setTtsLoadingLessonId(null);
    }
  }

  async function handleGenerateExport(lessonId: string, format: "pdf" | "epub") {
    const key = `${lessonId}:${format}`;
    setExportLoadingKey(key);
    setError(null);
    setInfo(null);
    try {
      const response = await fetch(`/api/catalog/lessons/${lessonId}/generate-export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format })
      });
      const data = (await response.json()) as {
        status?: string;
        job?: { id: string };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Falha ao enfileirar geracao de ${format}.`);
      }

      if (data.status === "already_generated") {
        setInfo(`${format.toUpperCase()} ja estava gerado para esta licao.`);
        router.refresh();
        return;
      }

      const jobId = data.job?.id;
      if (!jobId) {
        throw new Error(`Job de ${format} nao retornado.`);
      }

      const status = await waitForJobToFinish(jobId);
      if (status !== "succeeded") {
        throw new Error(`Falha na geracao de ${format}.`);
      }

      setInfo(`${format.toUpperCase()} gerado com sucesso.`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
    } finally {
      setExportLoadingKey(null);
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
                  <li id={`lesson-${lesson.id}`} key={lesson.id} className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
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
                          <p className="mt-2 text-xs text-zinc-500">Conteudo ainda nao gerado.</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {!lesson.markdownPreview ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateLessonContent(lesson.id)}
                            disabled={generationLoadingLessonId === lesson.id}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:border-indigo-500 hover:bg-indigo-500 hover:text-white disabled:opacity-60"
                          >
                            {generationLoadingLessonId === lesson.id ? "Gerando..." : "Gerar conteudo"}
                          </button>
                        ) : null}

                        {lesson.markdownPreview && !lesson.audioUrl ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateTts(lesson.id)}
                            disabled={ttsLoadingLessonId === lesson.id || lesson.ttsStatus === "running"}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 hover:border-amber-500 hover:bg-amber-500 hover:text-white disabled:opacity-60"
                          >
                            {ttsLoadingLessonId === lesson.id || lesson.ttsStatus === "running"
                              ? "Gerando audio..."
                              : "Gerar audio"}
                          </button>
                        ) : null}

                        {lesson.markdownPreview && !lesson.pdfUrl ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateExport(lesson.id, "pdf")}
                            disabled={exportLoadingKey === `${lesson.id}:pdf`}
                            className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-700 hover:border-sky-500 hover:bg-sky-500 hover:text-white disabled:opacity-60"
                          >
                            {exportLoadingKey === `${lesson.id}:pdf` ? "Gerando PDF..." : "Gerar PDF"}
                          </button>
                        ) : null}

                        {lesson.markdownPreview && !lesson.epubUrl ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateExport(lesson.id, "epub")}
                            disabled={exportLoadingKey === `${lesson.id}:epub`}
                            className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 hover:border-violet-500 hover:bg-violet-500 hover:text-white disabled:opacity-60"
                          >
                            {exportLoadingKey === `${lesson.id}:epub` ? "Gerando EPUB..." : "Gerar EPUB"}
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => handleCompleteLesson(lesson.id)}
                          disabled={!enrollment || actionLoadingLessonId === lesson.id || status === "completed"}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:opacity-60"
                        >
                          {actionLoadingLessonId === lesson.id ? "Salvando..." : status === "completed" ? "Concluida" : "Concluir"}
                        </button>
                      </div>
                    </div>
                    {lesson.audioUrl ? (
                      <audio controls preload="none" className="mt-3 w-full" src={lesson.audioUrl}>
                        Seu navegador nao suporta audio.
                      </audio>
                    ) : null}
                    {lesson.pdfUrl || lesson.epubUrl ? (
                      <div className="mt-3 flex items-center gap-3 text-xs">
                        {lesson.pdfUrl ? (
                          <a href={lesson.pdfUrl} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                            Baixar PDF
                          </a>
                        ) : null}
                        {lesson.epubUrl ? (
                          <a href={lesson.epubUrl} target="_blank" rel="noreferrer" className="text-violet-700 hover:underline">
                            Baixar EPUB
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      ))}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {info ? <p className="text-sm text-zinc-600">{info}</p> : null}
    </section>
  );
}
