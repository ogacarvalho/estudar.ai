"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LessonNodeViewer } from "@/components/lesson/lesson-node-viewer";
import { useFocusMode } from "@/components/step/hooks/use-focus-mode";
import { useReadingModeTts } from "@/components/step/hooks/use-reading-mode-tts";
import { useStepLearningFlow } from "@/components/step/hooks/use-step-learning-flow";
import { labelByBlockType } from "@/components/step/reading-utils";
import type { AIProviderName, LessonNodeItem } from "@/components/step/types";

type Props = {
  stepId: string;
  courseId: string;
  aiProvider: AIProviderName;
  aiModel: string;
  title: string;
  description: string;
  lessonNodes: LessonNodeItem[];
  isCompleted: boolean;
  isUnlocked: boolean;
};

const ACTIVE_CARD_COMPACT_RESET_MS = 260;

export function StepViewer({
  stepId,
  courseId,
  aiProvider,
  aiModel,
  title,
  description,
  lessonNodes: initialNodes,
  isCompleted,
  isUnlocked
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [pendingAutoOpenNodeId, setPendingAutoOpenNodeId] = useState<string | null>(null);
  const [compactedNodeId, setCompactedNodeId] = useState<string | null>(null);
  const compactTimeoutRef = useRef<number | null>(null);
  const focusMode = useFocusMode();

  const {
    nodes,
    loadingNodes,
    generatingNodeId,
    completing,
    allNodesHaveContent,
    handleGenerateNodeContent,
    handleComplete
  } = useStepLearningFlow({
    stepId,
    courseId,
    aiProvider,
    aiModel,
    initialNodes,
    isCompleted,
    isUnlocked,
    onError: setError
  });

  const {
    activeNodeId,
    setActiveNodeId,
    toggleNode,
    readingCtaNodeId,
    readingNode,
    readingVisible,
    openReadingMode,
    closeReadingMode,
    ttsState,
    ttsStatusText,
    activeReadingSegmentIndex
  } = useReadingModeTts({
    nodes,
    onError: setError
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    return () => {
      if (compactTimeoutRef.current !== null) {
        clearTimeout(compactTimeoutRef.current);
        compactTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingAutoOpenNodeId) return;

    const targetNode = nodes.find((node) => node.id === pendingAutoOpenNodeId);
    if (targetNode?.content) {
      setActiveNodeId(pendingAutoOpenNodeId);
      setPendingAutoOpenNodeId(null);
      return;
    }

    if (generatingNodeId !== pendingAutoOpenNodeId) {
      setPendingAutoOpenNodeId(null);
    }
  }, [generatingNodeId, nodes, pendingAutoOpenNodeId, setActiveNodeId]);

  useEffect(() => {
    if (compactTimeoutRef.current !== null) {
      clearTimeout(compactTimeoutRef.current);
      compactTimeoutRef.current = null;
    }

    if (!activeNodeId) {
      compactTimeoutRef.current = window.setTimeout(() => {
        setCompactedNodeId(null);
        compactTimeoutRef.current = null;
      }, ACTIVE_CARD_COMPACT_RESET_MS);
      return;
    }

    const activeNode = nodes.find((node) => node.id === activeNodeId);
    if (!activeNode?.content) {
      compactTimeoutRef.current = window.setTimeout(() => {
        setCompactedNodeId(null);
        compactTimeoutRef.current = null;
      }, ACTIVE_CARD_COMPACT_RESET_MS);
      return;
    }

    setCompactedNodeId(null);
  }, [activeNodeId, nodes]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (readingNode) {
        event.preventDefault();
        closeReadingMode();
        return;
      }

      if (activeNodeId) {
        event.preventDefault();
        setActiveNodeId(null);
        return;
      }

      event.preventDefault();
      router.push(`/course/${courseId}`);
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [activeNodeId, closeReadingMode, courseId, readingNode, router, setActiveNodeId]);

  const focusActive = focusMode && Boolean(activeNodeId);
  const blurClass = focusActive ? "blur-sm opacity-35" : "";

  return (
    <div
      className={`space-y-5 transition-all duration-300 ease-out ${
        isMounted ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
      }`}
      onClickCapture={(event) => {
        if (readingNode) return;
        if (!focusActive) return;

        const target = event.target as HTMLElement;
        const card = target.closest("[data-node-card='true']") as HTMLElement | null;

        if (!card) {
          setActiveNodeId(null);
          return;
        }

        const clickedCardId = card.dataset.nodeCardId ?? null;
        if (clickedCardId && clickedCardId !== activeNodeId) {
          setActiveNodeId(null);
          return;
        }

        if (clickedCardId === activeNodeId) return;
        setActiveNodeId(null);
      }}
    >
      <header
        className={`rounded-2xl border border-zinc-200 bg-white p-5 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50 ${blurClass}`}
      >
        <p className="text-xs uppercase tracking-wide text-muted">Etapa</p>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
      </header>

      {!isUnlocked ? (
        <div
          className={`rounded-2xl border border-zinc-200 bg-zinc-50 p-5 text-sm text-zinc-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] ${blurClass}`}
        >
          Esta etapa esta bloqueada. Conclua todas as etapas da fase anterior.
        </div>
      ) : (
        <section className="space-y-4">
          {loadingNodes ? (
            <div
              className={`rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-muted transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_12px_28px_rgba(15,23,42,0.08)] ${blurClass}`}
            >
              Gerando subetapas desta etapa...
            </div>
          ) : null}

          {nodes.map((node) => {
            const isActiveNode = activeNodeId === node.id;
            const shouldCompactCard = isActiveNode && compactedNodeId === node.id && Boolean(node.content);
            const shouldAnimateCardWidth = isActiveNode && Boolean(node.content);

            return (
            <article
              key={node.id}
              data-node-card="true"
              data-node-card-id={node.id}
              className={`w-full rounded-2xl border border-zinc-200 p-5 transition-[max-width,transform,box-shadow,border-color,background-color,opacity,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)] ${
                node.content ? "bg-white hover:bg-white" : "bg-zinc-100/60 hover:bg-zinc-100/80"
              } ${
                focusMode && activeNodeId && node.id !== activeNodeId
                  ? "scale-[0.995] blur-sm opacity-35"
                  : ""
              } ${
                shouldAnimateCardWidth
                  ? shouldCompactCard
                    ? "mx-auto max-w-[66.5rem]"
                    : "mx-auto max-w-[120rem]"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!node.content) return;
                    toggleNode(node.id);
                  }}
                  className="min-w-0 flex-1 text-left"
                  aria-expanded={activeNodeId === node.id}
                >
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-lg font-semibold">{node.title}</h2>
                    {node.content ? (
                      <span
                        className={`text-sm text-zinc-500 transition-transform duration-300 ${
                          activeNodeId === node.id ? "rotate-90" : ""
                        }`}
                      >
                        ▸
                      </span>
                    ) : null}
                  </div>
                </button>

                {!node.content ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setPendingAutoOpenNodeId(node.id);
                      void handleGenerateNodeContent(node.id);
                    }}
                    disabled={loadingNodes || generatingNodeId === node.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition-colors duration-200 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {generatingNodeId === node.id ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-300 border-t-emerald-700"
                          aria-hidden="true"
                        />
                        Abrindo...
                      </span>
                    ) : (
                      "Abrir"
                    )}
                  </button>
                ) : activeNodeId === node.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openReadingMode(node);
                      }}
                      aria-label="Abrir modo leitura"
                      title="Modo leitura"
                      className={`p-1.5 text-zinc-500 transition-[opacity,color] duration-300 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                        readingCtaNodeId === node.id ? "opacity-100" : "pointer-events-none opacity-0"
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-8 w-8"
                        aria-hidden="true"
                      >
                        <circle cx="6" cy="15" r="4" />
                        <circle cx="18" cy="15" r="4" />
                        <line x1="10" y1="15" x2="14" y2="15" />
                      </svg>
                    </button>
                  </div>
                ) : null}
              </div>

              <div
                className={`grid overflow-hidden transition-[grid-template-rows,opacity,margin,transform] duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  activeNodeId === node.id
                    ? "mt-4 grid-rows-[1fr] translate-y-0 opacity-100"
                    : "grid-rows-[0fr] -translate-y-1 opacity-0"
                }`}
                onTransitionEnd={(event) => {
                  if (event.propertyName !== "grid-template-rows") return;
                  if (activeNodeId !== node.id) return;
                  if (!node.content) return;
                  setCompactedNodeId(node.id);
                }}
              >
                <div className="min-h-0 overflow-hidden">
                  {node.content ? (
                    <div>
                      <LessonNodeViewer lesson={node.content} imageAsset={node.imageAsset ?? null} />
                    </div>
                  ) : null}
                </div>
              </div>
            </article>
          )})}

          {allNodesHaveContent ? (
            <div className={`flex items-center justify-center ${blurClass}`}>
              <button
                type="button"
                onClick={handleComplete}
                disabled={loadingNodes || completing || isCompleted}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCompleted ? "Etapa concluida" : completing ? "Concluindo..." : "Marcar como concluida"}
              </button>
            </div>
          ) : null}
        </section>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {readingNode?.content ? (
        <div
          className={`fixed inset-0 z-50 bg-white transition-opacity duration-200 ${
            readingVisible ? "opacity-100" : "opacity-0"
          }`}
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          <div
            className={`mx-auto h-full max-w-5xl overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-8 py-10 transition-all duration-200 sm:px-16 ${
              readingVisible ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
            }`}
          >
            <div className="mb-12 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <p>Modo leitura</p>
              <span aria-hidden="true">·</span>
              <p>ESC para sair</p>
              <span aria-hidden="true">·</span>
              <div className="inline-flex items-center gap-2 text-zinc-500">
                {ttsState === "loading" ? (
                  <span
                    className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700"
                    aria-hidden="true"
                  />
                ) : null}
                <span>{ttsStatusText}</span>
              </div>
            </div>

            <article
              className="mx-auto max-w-3xl space-y-10 text-[17px] leading-[1.65] text-zinc-800"
              style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
            >
              <header className="space-y-4">
                <h2
                  className={`rounded-lg px-2 py-1 text-3xl font-semibold leading-tight transition-colors duration-200 sm:text-4xl ${
                    activeReadingSegmentIndex === 0 ? "bg-emerald-100/80" : ""
                  }`}
                >
                  {readingNode.content.title}
                </h2>
                <p
                  className={`rounded-lg px-2 py-1 leading-[1.65] text-zinc-700 transition-colors duration-200 ${
                    activeReadingSegmentIndex === 1 ? "bg-emerald-100/80" : ""
                  }`}
                >
                  {readingNode.content.objective}
                </p>
              </header>

              <div className="space-y-10">
                {readingNode.content.blocks.map((block, index) => (
                  <section
                    key={`reader-block-${index}`}
                    className={`space-y-4 rounded-xl px-2 py-2 transition-colors duration-200 ${
                      activeReadingSegmentIndex === index + 2 ? "bg-emerald-100/70" : ""
                    }`}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                      {block.title || labelByBlockType(block.type)}
                    </p>

                    {block.type === "list" ? (
                      <ul className="list-disc space-y-2 pl-6 leading-[1.65] text-zinc-800">
                        {block.items.map((item, itemIndex) => (
                          <li key={`reader-item-${index}-${itemIndex}`}>{item}</li>
                        ))}
                      </ul>
                    ) : block.type === "practice" ? (
                      <p className="leading-[1.65] text-zinc-800">{block.instruction}</p>
                    ) : (
                      <p className="whitespace-pre-wrap leading-[1.65] text-zinc-800">{block.content}</p>
                    )}
                  </section>
                ))}
              </div>
            </article>
          </div>

        </div>
      ) : null}
    </div>
  );
}
