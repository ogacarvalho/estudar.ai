"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LessonNodeViewer } from "@/components/lesson/lesson-node-viewer";
import type { LessonContent } from "@/lib/types/lesson";

type LessonNodeItem = {
  id: string;
  title: string;
  objective: string;
  order: number;
  depth: "light" | "normal" | "deep";
  expectedConcepts: string[];
  content: LessonContent | null;
};

type Props = {
  stepId: string;
  courseId: string;
  aiProvider: "openai" | "ollama" | "mock";
  aiModel: string;
  title: string;
  description: string;
  objective: string;
  lessonNodes: LessonNodeItem[];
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
  lessonNodes: initialNodes,
  isCompleted,
  isUnlocked
}: Props) {
  const router = useRouter();
  const [nodes, setNodes] = useState<LessonNodeItem[]>(initialNodes);
  const [loadingNodes, setLoadingNodes] = useState(false);
  const [generatingNodeId, setGeneratingNodeId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({});

  const allNodesHaveContent = useMemo(
    () => nodes.length > 0 && nodes.every((node) => Boolean(node.content)),
    [nodes]
  );

  useEffect(() => {
    async function ensureLessonNodes() {
      if (!isUnlocked || nodes.length > 0) return;

      setLoadingNodes(true);
      setError(null);

      try {
        const response = await fetch(`/api/steps/${stepId}/generate-substeps`, {
          method: "POST"
        });

        const data = (await response.json()) as {
          lessonNodes?: Array<{
            id: string;
            title: string;
            objective: string;
            order: number;
            depth: "light" | "normal" | "deep";
            expectedConcepts?: unknown;
            content?: { contentJson?: LessonContent | null } | null;
          }>;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || "Falha ao gerar subetapas.");
        }

        setNodes(
          (data.lessonNodes || []).map((node) => ({
            id: node.id,
            title: node.title,
            objective: node.objective,
            order: node.order,
            depth: node.depth,
            expectedConcepts: Array.isArray(node.expectedConcepts)
              ? node.expectedConcepts.map((item) => String(item))
              : [],
            content: (node.content?.contentJson as LessonContent | null) ?? null
          }))
        );
      } catch (generationError) {
        setError(generationError instanceof Error ? generationError.message : "Erro inesperado.");
      } finally {
        setLoadingNodes(false);
      }
    }

    void ensureLessonNodes();
  }, [isUnlocked, nodes.length, stepId]);

  async function handleGenerateNodeContent(nodeId: string) {
    if (loadingNodes || generatingNodeId === nodeId) return;
    setGeneratingNodeId(nodeId);
    setError(null);

    try {
      const response = await fetch(`/api/lesson-nodes/${nodeId}/generate-content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ai: { provider: aiProvider, model: aiModel } })
      });

      const data = (await response.json()) as {
        content?: { contentJson?: LessonContent | null };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao gerar conteudo da subetapa.");
      }

      setNodes((current) =>
        current.map((node) =>
          node.id === nodeId ? { ...node, content: (data.content?.contentJson as LessonContent | null) ?? null } : node
        )
      );
      router.refresh();
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : "Erro inesperado.");
    } finally {
      setGeneratingNodeId(null);
    }
  }

  async function handleComplete() {
    if (loadingNodes || completing || isCompleted || !allNodesHaveContent) return;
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

  function toggleNode(nodeId: string) {
    setOpenNodes((current) => ({
      ...current,
      [nodeId]: !current[nodeId]
    }));
  }

  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)]">
        <p className="text-xs uppercase tracking-wide text-muted">Etapa</p>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
        <p className="mt-3 text-sm text-zinc-700">Objetivo: {objective}</p>
      </header>

      {!isUnlocked ? (
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 text-sm text-zinc-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)]">
          Esta etapa esta bloqueada. Conclua todas as etapas da fase anterior.
        </div>
      ) : (
        <section className="space-y-4">
          {loadingNodes ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-muted transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)]">
              Gerando subetapas desta etapa...
            </div>
          ) : null}

          {nodes.map((node) => (
            <article
              key={node.id}
              className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleNode(node.id)}
                  className="min-w-0 flex-1 text-left"
                  aria-expanded={Boolean(openNodes[node.id])}
                >
                  <p className="text-xs uppercase tracking-wide text-muted">Subetapa {node.order}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <h2 className="truncate text-lg font-semibold">{node.title}</h2>
                    <span
                      className={`text-sm text-zinc-500 transition-transform duration-300 ${
                        openNodes[node.id] ? "rotate-90" : ""
                      }`}
                    >
                      ▸
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleGenerateNodeContent(node.id)}
                  disabled={loadingNodes || Boolean(node.content) || generatingNodeId === node.id}
                  className="rounded-xl bg-ink px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {node.content
                    ? "Conteudo gerado"
                    : generatingNodeId === node.id
                      ? "Gerando..."
                  : "Gerar conteudo"}
                </button>
              </div>

              <div
                className={`grid overflow-hidden transition-all duration-300 ease-out ${
                  openNodes[node.id] ? "mt-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <p className="text-sm text-zinc-700">Objetivo: {node.objective}</p>
                  <p className="mt-1 text-xs text-muted">Profundidade: {node.depth}</p>
                  {node.expectedConcepts.length ? (
                    <p className="mt-1 text-xs text-muted">
                      Conceitos esperados: {node.expectedConcepts.join(", ")}
                    </p>
                  ) : null}

                  {node.content ? (
                    <div className="mt-4">
                      <LessonNodeViewer lesson={node.content} />
                    </div>
                  ) : null}
                </div>
              </div>
            </article>
          ))}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleComplete}
              disabled={loadingNodes || completing || isCompleted || !allNodesHaveContent}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCompleted ? "Etapa concluida" : completing ? "Concluindo..." : "Marcar como concluida"}
            </button>
          </div>
        </section>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
