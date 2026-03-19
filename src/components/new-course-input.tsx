"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScopeSelector } from "@/components/scope-selector";
import { DEFAULT_AI_MODEL, DEFAULT_AI_PROVIDER } from "@/lib/ai/config";
import type { CourseScope } from "@/lib/types/course";

const EXIT_ANIMATION_MS = 320;
const JOB_POLL_INTERVAL_MS = 1500;
const JOB_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const PREPARING_DURATION_MS = 20_000;
const PREPARING_TICK_MS = 100;

type CatalogPreviewCourse = {
  id: string;
  title: string;
  summary: string;
};

async function waitForGenerationJob(jobId: string): Promise<void> {
  const startedAt = Date.now();
  let pendingPolls = 0;

  for (;;) {
    const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
    const data = (await response.json()) as {
      job?: { status: "pending" | "running" | "succeeded" | "failed" | "canceled"; error?: string | null; lastError?: string | null };
      diagnostics?: {
        pendingJobs: number;
        runningJobs: number;
        stuckRunningOver10m: number;
        workerLikelyOffline: boolean;
      };
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Falha ao consultar geracao do curso.");
    }

    const status = data.job?.status;
    if (status === "succeeded") return;
    if (status === "failed" || status === "canceled") {
      throw new Error(data.job?.lastError || data.job?.error || "Geracao do curso falhou.");
    }
    if (!status) {
      throw new Error("Status de geracao invalido.");
    }

    console.log(
      JSON.stringify({
        event: "course.create.job_poll",
        jobId,
        status,
        diagnostics: data.diagnostics
      })
    );

    if (status === "pending") {
      pendingPolls += 1;
      if (data.diagnostics?.workerLikelyOffline && pendingPolls >= 5) {
        throw new Error("Worker de geracao parece offline. Rode npm run worker:generation e tente novamente.");
      }
      if (pendingPolls >= 40) {
        throw new Error("Fila de geracao ainda pendente. Inicie o worker (npm run worker:generation) e tente novamente.");
      }
    } else {
      pendingPolls = 0;
    }
    if (Date.now() - startedAt > JOB_POLL_TIMEOUT_MS) {
      throw new Error("Tempo limite aguardando geracao da trilha do curso.");
    }

    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));
  }
}

export function NewCourseInput({ catalogCourses }: { catalogCourses: CatalogPreviewCourse[] }) {
  const formId = "new-course-form";
  const router = useRouter();
  const preparingStartedAtRef = useRef<number | null>(null);
  const preparingCompletedRef = useRef(false);
  const modeTransitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const browseCarouselTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [prompt, setPrompt] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [scope, setScope] = useState<CourseScope>("medium");
  const [mode, setMode] = useState<"create" | "browse">("create");
  const [isModeTransitioning, setIsModeTransitioning] = useState(false);
  const [isBrowseCarouselVisible, setIsBrowseCarouselVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [preparingPercent, setPreparingPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const hasStartedTyping = prompt.trim().length > 0;
  const normalizedCatalogQuery = catalogQuery.trim().toLowerCase();
  const filteredCatalogCourses = normalizedCatalogQuery
    ? catalogCourses.filter((course) =>
        `${course.title} ${course.summary}`.toLowerCase().includes(normalizedCatalogQuery)
      )
    : catalogCourses;
  const carouselCourses = filteredCatalogCourses.length ? filteredCatalogCourses : catalogCourses;
  const controlsDisabled = loading || isExiting;
  const showPreparingState = loading && mode === "create";

  useEffect(() => {
    return () => {
      if (modeTransitionTimeoutRef.current) clearTimeout(modeTransitionTimeoutRef.current);
      if (browseCarouselTimeoutRef.current) clearTimeout(browseCarouselTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (mode !== "browse" || isModeTransitioning) {
      setIsBrowseCarouselVisible(false);
      if (browseCarouselTimeoutRef.current) clearTimeout(browseCarouselTimeoutRef.current);
      return;
    }

    if (browseCarouselTimeoutRef.current) clearTimeout(browseCarouselTimeoutRef.current);
    browseCarouselTimeoutRef.current = setTimeout(() => {
      setIsBrowseCarouselVisible(true);
    }, 180);
  }, [mode, isModeTransitioning]);

  useEffect(() => {
    if (!showPreparingState) {
      preparingStartedAtRef.current = null;
      preparingCompletedRef.current = false;
      setPreparingPercent(0);
      return;
    }

    preparingStartedAtRef.current = Date.now();
    preparingCompletedRef.current = false;
    setPreparingPercent(1);

    const intervalId = window.setInterval(() => {
      if (preparingCompletedRef.current) return;
      const startedAt = preparingStartedAtRef.current;
      if (!startedAt) return;

      const elapsed = Date.now() - startedAt;
      const nextPercent = Math.min(95, Math.max(1, Math.round((elapsed / PREPARING_DURATION_MS) * 95)));
      setPreparingPercent(nextPercent);
    }, PREPARING_TICK_MS);

    return () => window.clearInterval(intervalId);
  }, [showPreparingState]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode !== "create") return;
    if (controlsDisabled) return;
    setLoading(true);
    setError(null);
    let keepLoading = false;

    try {
      const payload = {
        prompt,
        scope,
        ai: {
          provider: DEFAULT_AI_PROVIDER,
          model: DEFAULT_AI_MODEL
        }
      };

      console.log(
        JSON.stringify({
          event: "course.create.input_payload",
          payload
        })
      );

      const response = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = (await response.json()) as { course?: { id: string }; job?: { id: string } | null; error?: string };

      if (!response.ok || !data.course) {
        throw new Error(data.error || "Nao foi possivel gerar o curso.");
      }

      if (data.job?.id) {
        await waitForGenerationJob(data.job.id);
      }

      preparingCompletedRef.current = true;
      setPreparingPercent(100);
      await new Promise((resolve) => setTimeout(resolve, 520));
      setIsExiting(true);
      keepLoading = true;
      await new Promise((resolve) => setTimeout(resolve, EXIT_ANIMATION_MS));
      router.push(`/course/${data.course.id}`);
      return;
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erro inesperado.");
      setIsExiting(false);
    } finally {
      if (!keepLoading) {
        setLoading(false);
      }
    }
  }

  function handleSwitchMode() {
    if (controlsDisabled) return;
    if (mode === "create") {
      router.push("/catalog");
      return;
    }
    setError(null);
    setIsModeTransitioning(true);

    if (modeTransitionTimeoutRef.current) {
      clearTimeout(modeTransitionTimeoutRef.current);
    }

    modeTransitionTimeoutRef.current = setTimeout(() => {
      setMode((current) => (current === "create" ? "browse" : "create"));
      setIsModeTransitioning(false);
    }, 170);
  }

  return (
    <div
      className={`relative pb-16 transition-all duration-300 ease-out ${
        isExiting ? "translate-y-2 opacity-0" : "opacity-100"
      }`}
    >
      <form
        id={formId}
        className={`home-hero-form space-y-5 rounded-3xl border border-zinc-200 bg-white p-6 shadow-[0_16px_40px_rgba(15,23,42,0.08)] transition-all duration-300 ${
          isExiting
            ? "pointer-events-none -translate-y-1 scale-[0.985] opacity-0"
            : "hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_20px_46px_rgba(15,23,42,0.12)]"
        }`}
        onSubmit={handleSubmit}
      >
        <header className="relative flex items-center justify-end">
          <h1 className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-center text-3xl font-semibold">
            {showPreparingState
              ? "Estamos preparando o seu curso..."
              : mode === "browse"
                ? "Buscar cursos"
                : "Criar curso"}
          </h1>
          <button
            type="button"
            onClick={handleSwitchMode}
            disabled={controlsDisabled}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors duration-200 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {mode === "create" ? "Buscar no catalogo" : "Criar"}
          </button>
        </header>

        <div
          className={`transition-all duration-200 ${isModeTransitioning ? "translate-y-1 opacity-0" : "translate-y-0 opacity-100"}`}
        >
          {mode === "create" ? (
            <div className="space-y-3">
              <div
                className={`grid overflow-hidden transition-all duration-500 ease-out ${
                  showPreparingState ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
                }`}
              >
                <div className="min-h-0 p-1">
                  <div className="rounded-3xl border border-zinc-200 bg-white p-2">
                    <input
                      id="prompt"
                      aria-label="Objetivo de estudo"
                      type="text"
                      value={prompt}
                      onChange={(event) => setPrompt(event.target.value)}
                      disabled={controlsDisabled}
                      placeholder="Eu quero aprender sobre planadores!"
                      className="w-full rounded-2xl border border-transparent bg-zinc-50 px-4 py-3 text-sm outline-none transition-colors focus:border-emerald-200 focus:bg-white"
                      required
                      minLength={4}
                    />
                  </div>
                </div>
              </div>

              <div
                className={`grid overflow-hidden transition-all duration-500 ease-out ${
                  showPreparingState ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-500 ease-out"
                      style={{ width: `${preparingPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-3xl border border-zinc-200 bg-white p-2">
                <input
                  type="text"
                  value={catalogQuery}
                  onChange={(event) => setCatalogQuery(event.target.value)}
                  placeholder="o que vamos aprender agora?"
                  className="w-full rounded-2xl border border-transparent bg-zinc-50 px-4 py-3 text-sm outline-none transition-colors focus:border-emerald-200 focus:bg-white"
                />
              </div>
            </div>
          )}
        </div>
      </form>

      <div
        className={`absolute bottom-0 left-1/2 -translate-x-1/2 transition-all duration-300 ${
          isExiting || mode === "browse" || showPreparingState
            ? "pointer-events-none translate-y-[70%] opacity-0"
            : "translate-y-1/2 opacity-100"
        }`}
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/90 p-1 shadow-[0_10px_26px_rgba(15,23,42,0.10)] backdrop-blur">
          <ScopeSelector value={scope} onChange={setScope} disabled={controlsDisabled || mode === "browse"} />
          <span className="h-5 w-px bg-zinc-200" />
          <button
            type="submit"
            form={formId}
            disabled={controlsDisabled || mode === "browse"}
            className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
              hasStartedTyping
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
                : "border-emerald-200 bg-emerald-200/80 text-emerald-800"
            }`}
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-300 border-t-emerald-700"
                  aria-hidden="true"
                />
                Gerando...
              </span>
            ) : (
              "Gerar"
            )}
          </button>
        </div>
      </div>
      {mode === "browse" ? (
        <div
          className={`pointer-events-none fixed bottom-5 left-1/2 z-20 w-[min(99vw,2360px)] -translate-x-1/2 transition-all duration-[1000ms] ease-out ${
            isBrowseCarouselVisible ? "translate-y-0 opacity-100" : "translate-y-7 opacity-0"
          }`}
        >
          <div className="relative overflow-hidden py-2">
            <div className="home-catalog-carousel-track flex w-max max-w-full items-stretch gap-4 py-1">
              {[...carouselCourses, ...carouselCourses].slice(0, 60).map((course, index) => (
                <article
                  key={`${course.id}-${index}`}
                  className="pointer-events-auto flex h-72 w-[416px] shrink-0 overflow-hidden rounded-3xl bg-white shadow-[0_12px_28px_rgba(15,23,42,0.14)]"
                >
                  <div className="relative w-1/2 overflow-hidden bg-gradient-to-br from-zinc-300 via-zinc-200 to-zinc-100">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.65),transparent_45%)]" />
                    <span className="absolute bottom-3 left-3 rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-zinc-700">
                      lorem ipsum
                    </span>
                  </div>
                  <div className="flex w-1/2 flex-col justify-between p-4">
                    <h3 className="text-base font-semibold leading-snug text-zinc-900" title={course.title}>
                      {course.title.length > 62 ? `${course.title.slice(0, 62)}...` : course.title}
                    </h3>
                    <p className="text-sm leading-snug text-zinc-500">
                      {course.summary.length > 180 ? `${course.summary.slice(0, 180)}...` : course.summary}
                    </p>
                  </div>
                </article>
              ))}
            </div>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-white via-white/88 to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-white via-white/88 to-transparent" />
          </div>
        </div>
      ) : null}
      {error ? <p className="mt-10 text-center text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
