"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LessonNodeViewer } from "@/components/lesson/lesson-node-viewer";
import { FOCUS_MODE_EVENT, FOCUS_MODE_STORAGE_KEY, readFocusMode } from "@/lib/focus-mode";
import { synthesizeKokoroSpeech } from "@/lib/tts/kokoro-reader";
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

function labelByBlockType(type: LessonContent["blocks"][number]["type"]): string {
  if (type === "example") return "Exemplo";
  if (type === "practice") return "Pratica";
  if (type === "tip") return "Dica";
  if (type === "warning") return "Atencao";
  if (type === "list") return "Lista";
  return "Texto";
}

function toReadingText(lesson: LessonContent): string {
  const parts: string[] = [lesson.title, lesson.objective];

  lesson.blocks.forEach((block) => {
    const title = block.title?.trim() || labelByBlockType(block.type);
    parts.push(title);

    if (block.type === "list") {
      parts.push(block.items.join(". "));
      return;
    }
    if (block.type === "practice") {
      parts.push(block.instruction);
      return;
    }
    parts.push(block.content);
  });

  return parts.join("\n\n");
}

function toBlockReadingText(block: LessonContent["blocks"][number]): string {
  if (block.type === "list") return block.items.join(". ");
  if (block.type === "practice") return block.instruction;
  return block.content;
}

type Props = {
  stepId: string;
  courseId: string;
  aiProvider: "openai" | "ollama" | "mock";
  aiModel: string;
  title: string;
  description: string;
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
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [readingCtaNodeId, setReadingCtaNodeId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [readingNode, setReadingNode] = useState<LessonNodeItem | null>(null);
  const [readingVisible, setReadingVisible] = useState(false);
  const [ttsState, setTtsState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [ttsProgress, setTtsProgress] = useState(0);
  const [isMounted, setIsMounted] = useState(false);
  const readingCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string>("");
  const ttsNodeIdRef = useRef<string | null>(null);
  const ttsInFlightRef = useRef(false);
  const ttsCooldownUntilRef = useRef(0);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  const allNodesHaveContent = useMemo(
    () => nodes.length > 0 && nodes.every((node) => Boolean(node.content)),
    [nodes]
  );

  const readingSegments = useMemo(() => {
    if (!readingNode?.content) return [] as Array<{ key: string; text: string }>;
    return [
      { key: "title", text: readingNode.content.title },
      { key: "objective", text: readingNode.content.objective },
      ...readingNode.content.blocks.map((block, index) => ({
        key: `block-${index}`,
        text: `${block.title || labelByBlockType(block.type)}. ${toBlockReadingText(block)}`
      }))
    ];
  }, [readingNode]);

  const activeReadingSegmentIndex = useMemo(() => {
    const canHighlight = ttsState === "playing" || ttsState === "paused";
    if (!canHighlight || readingSegments.length === 0) return -1;

    const weights = readingSegments.map((segment) => Math.max(segment.text.trim().length, 1));
    const totalWeight = weights.reduce((sum, current) => sum + current, 0);
    if (totalWeight <= 0) return -1;

    const target = Math.min(Math.max(ttsProgress, 0), 1) * totalWeight;
    let cumulative = 0;
    for (let index = 0; index < weights.length; index += 1) {
      cumulative += weights[index];
      if (target <= cumulative) {
        return index;
      }
    }
    return weights.length - 1;
  }, [readingSegments, ttsProgress, ttsState]);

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

  useEffect(() => {
    setFocusMode(readFocusMode());

    function handleStorage(event: StorageEvent) {
      if (event.key === FOCUS_MODE_STORAGE_KEY) {
        setFocusMode(event.newValue === "1");
      }
    }

    function handleFocusModeEvent(event: Event) {
      const custom = event as CustomEvent<{ enabled?: boolean }>;
      setFocusMode(Boolean(custom.detail?.enabled));
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener(FOCUS_MODE_EVENT, handleFocusModeEvent as EventListener);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(FOCUS_MODE_EVENT, handleFocusModeEvent as EventListener);
    };
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (!readingNode) return;
      if (event.key === "Escape") {
        stopTts();
        closeReadingMode();
        return;
      }

      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        if (event.repeat) return;
        void toggleReadingTts();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [readingNode]);

  useEffect(() => {
    setReadingCtaNodeId(null);

    if (!activeNodeId) return;
    const node = nodes.find((item) => item.id === activeNodeId);
    if (!node?.content) return;

    const timer = setTimeout(() => {
      setReadingCtaNodeId(activeNodeId);
    }, 500);

    return () => clearTimeout(timer);
  }, [activeNodeId, nodes]);

  useEffect(() => {
    if (!readingNode) return;
    const frame = requestAnimationFrame(() => setReadingVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [readingNode]);

  useEffect(() => {
    return () => {
      if (readingCloseTimer.current) {
        clearTimeout(readingCloseTimer.current);
      }
      stopTts();
      ttsCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      ttsCacheRef.current.clear();
    };
  }, []);

  useEffect(() => {
    function handlePageHide() {
      stopTts();
    }

    function handleVisibility() {
      if (document.visibilityState === "hidden") {
        stopTts();
      }
    }

    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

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
    setActiveNodeId((current) => (current === nodeId ? null : nodeId));
  }

  function openReadingMode(node: LessonNodeItem) {
    if (readingCloseTimer.current) {
      clearTimeout(readingCloseTimer.current);
      readingCloseTimer.current = null;
    }
    setReadingNode(node);
  }

  function closeReadingMode() {
    setReadingVisible(false);
    if (readingCloseTimer.current) {
      clearTimeout(readingCloseTimer.current);
    }
    readingCloseTimer.current = setTimeout(() => {
      setReadingNode(null);
      readingCloseTimer.current = null;
    }, 200);
  }

  function cleanupTtsResources() {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.ontimeupdate = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsUrlRef.current) {
      const isCached = Array.from(ttsCacheRef.current.values()).includes(ttsUrlRef.current);
      if (!isCached) {
        URL.revokeObjectURL(ttsUrlRef.current);
      }
      ttsUrlRef.current = "";
    }
    ttsNodeIdRef.current = null;
    ttsInFlightRef.current = false;
    setTtsProgress(0);
    setTtsState("idle");
  }

  function stopTts() {
    cleanupTtsResources();
  }

  async function toggleReadingTts() {
    if (!readingNode?.content) return;
    if (ttsState === "loading" || ttsInFlightRef.current) return;

    const now = Date.now();
    if (now < ttsCooldownUntilRef.current) return;
    setError(null);

    const currentAudio = ttsAudioRef.current;
    if (currentAudio && ttsNodeIdRef.current === readingNode.id) {
      if (currentAudio.paused) {
        await currentAudio.play();
        setTtsState("playing");
      } else {
        currentAudio.pause();
        setTtsState("paused");
      }
      return;
    }

    cleanupTtsResources();
    const cachedUrl = ttsCacheRef.current.get(readingNode.id);
    if (cachedUrl) {
      const cachedAudio = new Audio(cachedUrl);
      ttsAudioRef.current = cachedAudio;
      ttsUrlRef.current = cachedUrl;
      ttsNodeIdRef.current = readingNode.id;
      cachedAudio.ontimeupdate = () => {
        if (!Number.isFinite(cachedAudio.duration) || cachedAudio.duration <= 0) return;
        setTtsProgress(Math.min(cachedAudio.currentTime / cachedAudio.duration, 1));
      };
      cachedAudio.onended = () => {
        setTtsProgress(1);
        setTtsState("paused");
      };
      await cachedAudio.play();
      setTtsState("playing");
      return;
    }

    setTtsState("loading");
    ttsInFlightRef.current = true;
    ttsCooldownUntilRef.current = now + 1000;

    try {
      const abort = new AbortController();
      ttsAbortRef.current = abort;

      const url = await synthesizeKokoroSpeech({
        text: toReadingText(readingNode.content),
        signal: abort.signal,
        timeoutMs: 180000
      });

      if (ttsAbortRef.current !== abort) {
        URL.revokeObjectURL(url);
        return;
      }

      const previousCached = ttsCacheRef.current.get(readingNode.id);
      if (previousCached && previousCached !== url) {
        URL.revokeObjectURL(previousCached);
      }
      ttsCacheRef.current.set(readingNode.id, url);
      if (ttsCacheRef.current.size > 5) {
        const oldestKey = ttsCacheRef.current.keys().next().value;
        if (oldestKey) {
          const oldestUrl = ttsCacheRef.current.get(oldestKey);
          if (oldestUrl) {
            URL.revokeObjectURL(oldestUrl);
          }
          ttsCacheRef.current.delete(oldestKey);
        }
      }

      ttsUrlRef.current = url;
      ttsNodeIdRef.current = readingNode.id;

      const audio = new Audio(url);
      ttsAudioRef.current = audio;
      audio.ontimeupdate = () => {
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
        setTtsProgress(Math.min(audio.currentTime / audio.duration, 1));
      };
      audio.onended = () => {
        setTtsProgress(1);
        setTtsState("paused");
      };
      await audio.play();
      setTtsState("playing");
    } catch (error) {
      const isAbort = error instanceof Error && error.name === "AbortError";
      if (!isAbort) {
        console.error(error);
        setError(error instanceof Error ? error.message : "Falha ao gerar audio.");
      }
      setTtsState("idle");
    } finally {
      if (ttsAbortRef.current) {
        ttsAbortRef.current = null;
      }
      ttsInFlightRef.current = false;
    }
  }

  const focusActive = focusMode && Boolean(activeNodeId);
  const blurClass = focusActive ? "blur-sm opacity-35" : "";
  const ttsStatusText =
    ttsState === "loading"
      ? "Gerando audio..."
      : ttsState === "playing"
        ? "Tocando (ESPACO pausa)"
        : ttsState === "paused"
          ? "Pausado (ESPACO retoma)"
          : "Pressione ESPACO para ouvir";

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
        className={`rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)] ${blurClass}`}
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

          {nodes.map((node) => (
            <article
              key={node.id}
              data-node-card="true"
              data-node-card-id={node.id}
              className={`rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)] ${
                focusMode && activeNodeId && node.id !== activeNodeId
                  ? "scale-[0.995] blur-sm opacity-35"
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
                      void handleGenerateNodeContent(node.id);
                    }}
                    disabled={loadingNodes || generatingNodeId === node.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition-colors duration-200 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {generatingNodeId === node.id ? "Gerando..." : "Gerar"}
                  </button>
                ) : activeNodeId === node.id ? (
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
                ) : null}
              </div>

              <div
                className={`grid overflow-hidden transition-all duration-300 ease-out ${
                  activeNodeId === node.id ? "mt-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  {node.content ? (
                    <div>
                      <LessonNodeViewer lesson={node.content} />
                    </div>
                  ) : null}
                </div>
              </div>
            </article>
          ))}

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
                      <p className="whitespace-pre-wrap leading-[1.65] text-zinc-800">
                        {block.content}
                      </p>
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
