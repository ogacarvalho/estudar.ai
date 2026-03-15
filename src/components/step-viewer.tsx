"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { LessonNodeViewer } from "@/components/lesson/lesson-node-viewer";
import {
  STEP_CARD_WIDTH_TRANSITION_CLASS,
  STEP_NODE_CONTENT_TRANSITION_CLASS,
  STEP_PREMIUM_EASING_CLASS
} from "@/components/step/animation.constants";
import { NodeCardHeader } from "@/components/step/node-card-header";
import { StepCompletionAction } from "@/components/step/step-completion-action";
import { useNodeCardCompaction } from "@/components/step/hooks/use-node-card-compaction";
import { StepHeader } from "@/components/step/step-header";
import { StepStatusCard } from "@/components/step/step-status-card";
import { useFocusMode } from "@/components/step/hooks/use-focus-mode";
import { useReadingModeTts } from "@/components/step/hooks/use-reading-mode-tts";
import { useStepLearningFlow } from "@/components/step/hooks/use-step-learning-flow";
import { labelByBlockType } from "@/components/step/reading-utils";
import type { StepViewerProps } from "@/components/step/types";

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
}: StepViewerProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [readingFullscreenEnabled, setReadingFullscreenEnabled] = useState(false);
  const [pendingAutoOpenNodeId, setPendingAutoOpenNodeId] = useState<string | null>(null);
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

  const compactionNodes = useMemo(
    () =>
      nodes.map((node) => ({
        id: node.id,
        hasContent: Boolean(node.content)
      })),
    [nodes]
  );

  const { compactedNodeId, handleExpandedTransitionEnd } = useNodeCardCompaction({
    activeNodeId,
    nodes: compactionNodes
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    async function syncReadingFullscreen() {
      if (!readingNode) {
        if (document.fullscreenElement) {
          try {
            await document.exitFullscreen();
          } catch {
            // Ignore browsers that block or don't support full exit flow.
          }
        }
        setReadingFullscreenEnabled(false);
        return;
      }

      if (document.fullscreenElement) {
        setReadingFullscreenEnabled(true);
        return;
      }

      try {
        await document.documentElement.requestFullscreen();
        setReadingFullscreenEnabled(Boolean(document.fullscreenElement));
      } catch {
        setReadingFullscreenEnabled(false);
      }
    }

    void syncReadingFullscreen();
  }, [readingNode]);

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
      <StepHeader title={title} description={description} className={blurClass} />

      {!isUnlocked ? (
        <StepStatusCard
          className={blurClass}
          message="Esta etapa esta bloqueada. Conclua todas as etapas da fase anterior."
        />
      ) : (
        <section className="space-y-4">
          {loadingNodes ? (
            <StepStatusCard
              className={`${blurClass} bg-white text-muted`}
              message="Gerando subetapas desta etapa..."
            />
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
              className={`w-full rounded-2xl border border-zinc-200 p-5 transition-[max-width,transform,box-shadow,border-color,background-color,opacity,filter] ${STEP_CARD_WIDTH_TRANSITION_CLASS} ${STEP_PREMIUM_EASING_CLASS} hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)] ${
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
              <NodeCardHeader
                title={node.title}
                hasContent={Boolean(node.content)}
                isActive={activeNodeId === node.id}
                onToggle={(event) => {
                  event.stopPropagation();
                  if (!node.content) return;
                  toggleNode(node.id);
                }}
                action={
                  !node.content ? (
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
                  ) : null
                }
              />

              <div
                className={`grid overflow-hidden transition-[grid-template-rows,opacity,margin,transform] ${STEP_NODE_CONTENT_TRANSITION_CLASS} ${STEP_PREMIUM_EASING_CLASS} ${
                  activeNodeId === node.id
                    ? "mt-4 grid-rows-[1fr] translate-y-0 opacity-100"
                    : "grid-rows-[0fr] -translate-y-1 opacity-0"
                }`}
                onTransitionEnd={(event) => {
                  handleExpandedTransitionEnd({
                    event,
                    nodeId: node.id,
                    hasContent: Boolean(node.content)
                  });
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
            <StepCompletionAction
              className={blurClass}
              onComplete={handleComplete}
              disabled={loadingNodes || completing || isCompleted}
              label={isCompleted ? "Etapa concluida" : completing ? "Concluindo..." : "Marcar como concluida"}
            />
          ) : null}
        </section>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {portalReady && readingNode?.content
        ? createPortal(
            <div
              className={`fixed inset-0 z-[80] bg-white transition-opacity duration-200 ${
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
                  <p>{readingFullscreenEnabled ? "Tela cheia ativa" : "Tela cheia opcional"}</p>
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
                  style={{ fontFamily: '"IBM Plex Sans", sans-serif', zoom: "1.3" }}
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
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
