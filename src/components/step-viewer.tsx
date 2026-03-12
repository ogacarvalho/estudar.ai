"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LessonRenderer } from "@/components/lesson/lesson-renderer";
import type { LessonContent } from "@/lib/types/lesson";

type Props = {
  stepId: string;
  courseId: string;
  aiProvider: "openai" | "ollama" | "mock";
  aiModel: string;
  title: string;
  description: string;
  objective: string;
  content: LessonContent | null;
  isCompleted: boolean;
  isUnlocked: boolean;
};

export function StepViewer({
  stepId,
  courseId,
  aiProvider,
  aiModel,
  title,
  description,
  objective,
  content: initialContent,
  isCompleted,
  isUnlocked
}: Props) {
  const router = useRouter();
  const [content, setContent] = useState<LessonContent | null>(initialContent);
  const [loading, setLoading] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerateContent() {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/steps/${stepId}/generate-content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ai: { provider: aiProvider, model: aiModel } })
      });
      const data = (await response.json()) as {
        content?: { contentJson?: LessonContent | null };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao gerar conteudo.");
      }

      setContent(data.content?.contentJson ?? null);
      router.refresh();
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }

  async function handleComplete() {
    setCompleting(true);
    setError(null);

    try {
      const response = await fetch(`/api/steps/${stepId}/complete`, { method: "POST" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Falha ao concluir etapa.");
      }

      router.push(`/course/${courseId}`);
      router.refresh();
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : "Erro inesperado.");
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-zinc-200 bg-white p-5">
        <p className="text-xs uppercase tracking-wide text-muted">Etapa</p>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
        <p className="mt-3 text-sm text-zinc-700">Objetivo: {objective}</p>
      </header>

      {!isUnlocked ? (
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 text-sm text-zinc-600">
          Esta etapa esta bloqueada. Conclua todas as etapas da fase anterior.
        </div>
      ) : (
        <>
          {content ? (
            <LessonRenderer lesson={content} />
          ) : (
            <section className="rounded-2xl border border-zinc-200 bg-white p-5">
              <div className="space-y-3">
                <p className="text-sm text-muted">Conteudo ainda nao gerado para esta etapa.</p>
                <button
                  type="button"
                  onClick={handleGenerateContent}
                  disabled={loading}
                  className="rounded-xl bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {loading ? "Gerando..." : "Gerar aula estruturada"}
                </button>
              </div>
            </section>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleComplete}
              disabled={completing || isCompleted || !content}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCompleted ? "Etapa concluida" : completing ? "Concluindo..." : "Marcar como concluida"}
            </button>
          </div>
        </>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
