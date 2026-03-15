"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScopeSelector } from "@/components/scope-selector";
import { DEFAULT_AI_MODEL, DEFAULT_AI_PROVIDER } from "@/lib/ai/config";
import type { CourseScope } from "@/lib/types/course";

const EXIT_ANIMATION_MS = 320;
const JOB_POLL_INTERVAL_MS = 1500;
const JOB_POLL_TIMEOUT_MS = 10 * 60 * 1000;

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

export function NewCourseInput() {
  const formId = "new-course-form";
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [scope, setScope] = useState<CourseScope>("medium");
  const [loading, setLoading] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasStartedTyping = prompt.trim().length > 0;
  const controlsDisabled = loading || isExiting;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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

  return (
    <div
      className={`relative pb-16 transition-all duration-300 ease-out ${
        isExiting ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100"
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
        <header className="text-center">
          <h1 className="text-3xl font-semibold">O que estudar agora?</h1>
        </header>

        <div>
          <textarea
            id="prompt"
            aria-label="Objetivo de estudo"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            disabled={controlsDisabled}
            rows={4}
            placeholder="Eu quero aprender sobre planadores!"
            className="w-full min-h-[7.5rem] max-h-[12rem] resize-y rounded-3xl border border-zinc-200 bg-white p-4 text-sm leading-relaxed outline-none ring-accent placeholder:text-zinc-400 focus:ring-2"
            required
            minLength={4}
          />
        </div>

      </form>

      <div
        className={`home-hero-controls absolute bottom-0 left-1/2 -translate-x-1/2 transition-all duration-300 ${
          isExiting ? "pointer-events-none translate-y-[70%] opacity-0" : "translate-y-1/2 opacity-100"
        }`}
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/90 p-1 shadow-[0_10px_26px_rgba(15,23,42,0.10)] backdrop-blur">
          <ScopeSelector value={scope} onChange={setScope} disabled={controlsDisabled} />
          <span className="h-5 w-px bg-zinc-200" />
          <button
            type="submit"
            form={formId}
            disabled={controlsDisabled}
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
                Gerando trilha...
              </span>
            ) : (
              "Gerar"
            )}
          </button>
        </div>
      </div>
      {error ? <p className="mt-10 text-center text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
