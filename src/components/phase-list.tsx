"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const JOB_POLL_INTERVAL_MS = 1500;
const JOB_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const EXIT_ANIMATION_MS = 320;

type StepItem = {
  id: string;
  title: string;
  order: number;
  isCompleted: boolean;
  lessonNodes: Array<{
    id: string;
    content: { id: string; contentJson: unknown | null } | null;
  }>;
};

type PhaseItem = {
  id: string;
  title: string;
  description: string;
  objective: string;
  order: number;
  isUnlocked: boolean;
  steps: StepItem[];
};

type Props = {
  courseId: string;
  phases: PhaseItem[];
  focusMode: boolean;
  onActivePhaseChange: (phaseId: string | null) => void;
};

function getAcceptedJobId(response: Response, data: { job?: { id?: string } | null } | null | undefined): string | null {
  if (response.status !== 202) return null;
  return typeof data?.job?.id === "string" ? data.job.id : null;
}

async function pollGenerationJob(jobId: string): Promise<void> {
  const startedAt = Date.now();

  for (;;) {
    const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
    const data = (await response.json()) as {
      job?: { status: "pending" | "running" | "succeeded" | "failed" | "canceled"; error?: string | null; lastError?: string | null };
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Falha ao consultar job de geracao.");
    }

    const status = data.job?.status;
    if (status === "succeeded") return;
    if (status === "failed" || status === "canceled") {
      throw new Error(data.job?.lastError || data.job?.error || "Job de geracao falhou.");
    }
    if (!status) {
      throw new Error("Job de geracao retornou status invalido.");
    }

    if (Date.now() - startedAt > JOB_POLL_TIMEOUT_MS) {
      throw new Error("Tempo limite ao aguardar job de geracao.");
    }

    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));
  }
}

export function PhaseList({
  courseId,
  phases,
  focusMode,
  onActivePhaseChange
}: Props) {
  const router = useRouter();
  const [activePhaseId, setActivePhaseId] = useState<string | null>(null);
  const [openingStepId, setOpeningStepId] = useState<string | null>(null);
  const [isExitingToStep, setIsExitingToStep] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  function togglePhase(phaseId: string) {
    setActivePhaseId((current) => (current === phaseId ? null : phaseId));
  }

  useEffect(() => {
    onActivePhaseChange(activePhaseId);
  }, [activePhaseId, onActivePhaseChange]);

  useEffect(() => {
    if (!activePhaseId) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (!target || !containerRef.current) return;

      const activeCard = containerRef.current.querySelector<HTMLElement>(
        `[data-phase-card-id="${activePhaseId}"]`
      );

      if (!activeCard) return;
      if (activeCard.contains(target)) return;
      setActivePhaseId(null);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [activePhaseId]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (activePhaseId) {
        event.preventDefault();
        setActivePhaseId(null);
        return;
      }

      event.preventDefault();
      router.push("/");
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [activePhaseId, router]);

  return (
    <div
      ref={containerRef}
      className={`space-y-4 transition-all duration-300 ease-out ${
        isExitingToStep ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100"
      }`}
    >
      {phases.map((phase) => (
        <section
          key={phase.id}
          data-phase-card-id={phase.id}
          className={`rounded-2xl border border-zinc-200 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)] ${
            phase.isUnlocked ? "bg-white hover:bg-white" : "bg-zinc-50/70 hover:bg-zinc-100/60"
          } ${
            focusMode && activePhaseId && phase.id !== activePhaseId
              ? "scale-[0.995] blur-sm opacity-35"
              : ""
          }`}
        >
          <button
            type="button"
            onClick={() => togglePhase(phase.id)}
            className="flex w-full items-start justify-between gap-4 text-left"
            aria-expanded={activePhaseId === phase.id}
          >
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Fase {phase.order}</p>
              <h2 className="text-lg font-semibold">{phase.title}</h2>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  phase.isUnlocked ? "bg-teal-50 text-teal-800" : "bg-zinc-100 text-zinc-500"
                }`}
              >
                {phase.isUnlocked ? "Liberada" : "Bloqueada"}
              </span>
              <span
                className={`text-sm font-semibold text-zinc-500 transition-transform duration-300 ${
                  activePhaseId === phase.id ? "rotate-90" : ""
                }`}
              >
                ›
              </span>
            </div>
          </button>

          <div
            className={`grid overflow-hidden transition-all duration-300 ease-out ${
              activePhaseId === phase.id ? "mt-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="min-h-0 overflow-hidden">
              <p className="text-sm text-muted">{phase.description}</p>
              <ul className="mt-4 space-y-2">
                {phase.steps.map((step) => {
                  const disabled = !phase.isUnlocked;
                  const hasGeneratedSubsteps = step.lessonNodes.length > 0;

                  if (disabled) {
                    return (
                      <li
                        key={step.id}
                        className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-100/80 p-3 transition-all duration-200"
                      >
                        <div>
                          <p className="text-sm font-medium">
                            {phase.order}.{step.order} {step.title}
                          </p>
                          <p className="text-xs text-muted">Conteudo pendente</p>
                        </div>
                        <span className="text-xs text-zinc-500">Conclua fase anterior</span>
                      </li>
                    );
                  }

                  if (hasGeneratedSubsteps) {
                    return (
                      <li key={step.id}>
                        <Link
                          href={`/course/${courseId}/step/${step.id}`}
                          className={`block rounded-xl border p-3 text-ink transition-all duration-200 hover:-translate-y-0.5 hover:text-ink hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)] ${
                            step.isCompleted
                              ? "border-emerald-200 bg-emerald-50/70 hover:border-emerald-300 hover:bg-emerald-50/85"
                              : "border-zinc-200 bg-white hover:border-zinc-300 hover:bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium">
                              {phase.order}.{step.order} {step.title}
                            </p>
                            {step.isCompleted ? (
                              <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                                Concluida
                              </span>
                            ) : null}
                          </div>
                        </Link>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={step.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-100/60 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:bg-zinc-100/80 hover:shadow-[0_10px_24px_rgba(15,23,42,0.08)]"
                    >
                      <div>
                        <p className="text-sm font-medium">
                          {phase.order}.{step.order} {step.title}
                        </p>
                        <p className="text-xs text-muted">Conteudo pendente</p>
                      </div>
                      <button
                        type="button"
                        disabled={openingStepId === step.id}
                        onClick={async () => {
                          if (openingStepId) return;
                          setOpeningStepId(step.id);
                          let redirected = false;
                          try {
                            const response = await fetch(`/api/steps/${step.id}/generate-substeps`, {
                              method: "POST"
                            });
                            const data = (await response.json()) as {
                              lessonNodes?: Array<unknown>;
                              job?: { id: string } | null;
                              error?: string;
                            };

                            if (!response.ok) {
                              throw new Error(data.error || "Nao foi possivel gerar subetapas.");
                            }

                            const acceptedJobId = getAcceptedJobId(response, data);
                            if (acceptedJobId) {
                              await pollGenerationJob(acceptedJobId);
                            }

                            setIsExitingToStep(true);
                            await new Promise((resolve) => setTimeout(resolve, EXIT_ANIMATION_MS));
                            redirected = true;
                            router.push(`/course/${courseId}/step/${step.id}`);
                          } catch (error) {
                            console.error(error);
                          } finally {
                            if (!redirected) {
                              setOpeningStepId((current) => (current === step.id ? null : current));
                              setIsExitingToStep(false);
                            }
                          }
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-600 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {openingStepId === step.id ? (
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-600"
                              aria-hidden="true"
                            />
                            Abrindo...
                          </span>
                        ) : (
                          "Abrir"
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
