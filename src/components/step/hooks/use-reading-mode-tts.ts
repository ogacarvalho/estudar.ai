"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { synthesizeKokoroSpeech } from "@/lib/tts/kokoro-reader";
import { labelByBlockType, toBlockReadingText } from "@/components/step/reading-utils";
import type { LessonNodeItem } from "@/components/step/types";

type TtsState = "idle" | "loading" | "playing" | "paused";

type UseReadingModeTtsInput = {
  nodes: LessonNodeItem[];
  onError: (message: string | null) => void;
};

export function useReadingModeTts(input: UseReadingModeTtsInput) {
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [readingCtaNodeId, setReadingCtaNodeId] = useState<string | null>(null);
  const [readingNode, setReadingNode] = useState<LessonNodeItem | null>(null);
  const [readingVisible, setReadingVisible] = useState(false);
  const [ttsState, setTtsState] = useState<TtsState>("idle");
  const [activeReadingSegmentIndex, setActiveReadingSegmentIndex] = useState(-1);

  const readingCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string>("");
  const ttsNodeIdRef = useRef<string | null>(null);
  const ttsInFlightRef = useRef(false);
  const ttsCooldownUntilRef = useRef(0);
  const ttsSessionRef = useRef(0);
  const ttsAbortControllersRef = useRef<Set<AbortController>>(new Set());
  const ttsPrefetchInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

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

  useEffect(() => {
    setReadingCtaNodeId(null);

    if (!activeNodeId) return;
    const node = input.nodes.find((item) => item.id === activeNodeId);
    if (!node?.content) return;

    const timer = setTimeout(() => {
      setReadingCtaNodeId(activeNodeId);
    }, 500);

    return () => clearTimeout(timer);
  }, [activeNodeId, input.nodes]);

  useEffect(() => {
    if (!readingNode) return;
    const frame = requestAnimationFrame(() => setReadingVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [readingNode]);

  function cleanupTtsResources(options?: { keepState?: boolean }) {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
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
    if (!options?.keepState) {
      setTtsState("idle");
      setActiveReadingSegmentIndex(-1);
    }
  }

  function abortAllSynthesisRequests() {
    ttsAbortControllersRef.current.forEach((controller) => controller.abort());
    ttsAbortControllersRef.current.clear();
    ttsPrefetchInFlightRef.current.clear();
  }

  function cacheKey(nodeId: string, segmentIndex: number): string {
    return `${nodeId}:${segmentIndex}`;
  }

  function cacheSegmentUrl(key: string, url: string) {
    const previous = ttsCacheRef.current.get(key);
    if (previous && previous !== url) {
      URL.revokeObjectURL(previous);
    }
    ttsCacheRef.current.set(key, url);

    while (ttsCacheRef.current.size > 30) {
      const oldestKey = ttsCacheRef.current.keys().next().value;
      if (!oldestKey) break;
      const oldestUrl = ttsCacheRef.current.get(oldestKey);
      if (oldestUrl) {
        URL.revokeObjectURL(oldestUrl);
      }
      ttsCacheRef.current.delete(oldestKey);
    }
  }

  async function getSegmentAudioUrl(inputData: {
    nodeId: string;
    segmentIndex: number;
    text: string;
    sessionId: number;
  }): Promise<string> {
    const key = cacheKey(inputData.nodeId, inputData.segmentIndex);
    const cachedUrl = ttsCacheRef.current.get(key);
    if (cachedUrl) return cachedUrl;

    const controller = new AbortController();
    ttsAbortControllersRef.current.add(controller);
    let url = "";
    try {
      url = await synthesizeKokoroSpeech({
        text: inputData.text,
        signal: controller.signal,
        timeoutMs: 180000
      });
    } finally {
      ttsAbortControllersRef.current.delete(controller);
    }

    if (ttsSessionRef.current !== inputData.sessionId) {
      URL.revokeObjectURL(url);
      throw new Error("Sessao TTS descontinuada.");
    }

    cacheSegmentUrl(key, url);
    return url;
  }

  function prefetchNextSegment(inputData: {
    nodeId: string;
    nextSegmentIndex: number;
    sessionId: number;
    segments: Array<{ key: string; text: string }>;
  }) {
    if (ttsSessionRef.current !== inputData.sessionId) return;
    if (readingNode?.id !== inputData.nodeId) return;
    if (inputData.nextSegmentIndex >= inputData.segments.length) return;

    const segment = inputData.segments[inputData.nextSegmentIndex];
    const key = cacheKey(inputData.nodeId, inputData.nextSegmentIndex);
    if (ttsCacheRef.current.has(key)) return;
    if (ttsPrefetchInFlightRef.current.has(key)) return;

    const prefetchPromise = getSegmentAudioUrl({
      nodeId: inputData.nodeId,
      segmentIndex: inputData.nextSegmentIndex,
      text: segment.text,
      sessionId: inputData.sessionId
    })
      .then(() => {})
      .catch((error) => {
        const isAbort = error instanceof Error && error.name === "AbortError";
        const isStaleSession = error instanceof Error && error.message === "Sessao TTS descontinuada.";
        if (!isAbort && !isStaleSession) {
          console.error(error);
        }
      })
      .finally(() => {
        ttsPrefetchInFlightRef.current.delete(key);
      });

    ttsPrefetchInFlightRef.current.set(key, prefetchPromise);
  }

  function startSegmentPlayback(inputData: {
    nodeId: string;
    segmentIndex: number;
    sessionId: number;
    segments: Array<{ key: string; text: string }>;
  }) {
    if (ttsSessionRef.current !== inputData.sessionId) return;
    if (readingNode?.id !== inputData.nodeId) return;

    if (inputData.segmentIndex >= inputData.segments.length) {
      setTtsState("paused");
      return;
    }

    const segment = inputData.segments[inputData.segmentIndex];
    setActiveReadingSegmentIndex(inputData.segmentIndex);
    setTtsState("loading");
    ttsInFlightRef.current = true;

    void getSegmentAudioUrl({
      nodeId: inputData.nodeId,
      segmentIndex: inputData.segmentIndex,
      text: segment.text,
      sessionId: inputData.sessionId
    })
      .then(async (url) => {
        if (ttsSessionRef.current !== inputData.sessionId) return;
        if (readingNode?.id !== inputData.nodeId) return;

        const audio = new Audio(url);
        ttsAudioRef.current = audio;
        ttsUrlRef.current = url;
        ttsNodeIdRef.current = inputData.nodeId;
        prefetchNextSegment({
          nodeId: inputData.nodeId,
          nextSegmentIndex: inputData.segmentIndex + 1,
          sessionId: inputData.sessionId,
          segments: inputData.segments
        });

        audio.onended = () => {
          if (ttsSessionRef.current !== inputData.sessionId) return;
          ttsAudioRef.current = null;
          ttsUrlRef.current = "";
          startSegmentPlayback({
            ...inputData,
            segmentIndex: inputData.segmentIndex + 1
          });
        };
        audio.onerror = () => {
          if (ttsSessionRef.current !== inputData.sessionId) return;
          input.onError("Falha ao reproduzir audio.");
          cleanupTtsResources();
        };

        await audio.play();
        if (ttsSessionRef.current !== inputData.sessionId) return;
        setTtsState("playing");
      })
      .catch((error) => {
        if (ttsSessionRef.current !== inputData.sessionId) return;

        const isAbort = error instanceof Error && error.name === "AbortError";
        const isStaleSession = error instanceof Error && error.message === "Sessao TTS descontinuada.";
        if (!isAbort && !isStaleSession) {
          console.error(error);
          input.onError(error instanceof Error ? error.message : "Falha ao gerar audio.");
        }
        cleanupTtsResources();
      })
      .finally(() => {
        if (ttsSessionRef.current !== inputData.sessionId) return;
        ttsInFlightRef.current = false;
      });
  }

  function stopTts() {
    ttsSessionRef.current += 1;
    abortAllSynthesisRequests();
    cleanupTtsResources();
  }

  function closeReadingMode() {
    stopTts();
    setReadingVisible(false);
    if (readingCloseTimer.current) {
      clearTimeout(readingCloseTimer.current);
    }
    readingCloseTimer.current = setTimeout(() => {
      setReadingNode(null);
      readingCloseTimer.current = null;
    }, 200);
  }

  async function toggleReadingTts() {
    if (!readingNode?.content) return;
    if (ttsState === "loading" || ttsInFlightRef.current) return;

    const now = Date.now();
    if (now < ttsCooldownUntilRef.current) return;
    input.onError(null);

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

    ttsSessionRef.current += 1;
    const sessionId = ttsSessionRef.current;
    cleanupTtsResources({ keepState: true });
    ttsCooldownUntilRef.current = now + 1000;

    const startIndex =
      ttsState === "paused" && activeReadingSegmentIndex >= 0 && activeReadingSegmentIndex < readingSegments.length - 1
        ? activeReadingSegmentIndex + 1
        : 0;

    startSegmentPlayback({
      nodeId: readingNode.id,
      segmentIndex: startIndex,
      sessionId,
      segments: readingSegments
    });
  }

  function openReadingMode(node: LessonNodeItem) {
    if (readingCloseTimer.current) {
      clearTimeout(readingCloseTimer.current);
      readingCloseTimer.current = null;
    }
    setReadingNode(node);
  }

  function toggleNode(nodeId: string) {
    setActiveNodeId((current) => (current === nodeId ? null : nodeId));
  }

  useEffect(() => {
    stopTts();
  }, [readingNode?.id]);

  useEffect(() => {
    function handleReadingShortcuts(event: KeyboardEvent) {
      if (!readingNode) return;
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        if (event.repeat) return;
        void toggleReadingTts();
      }
    }

    window.addEventListener("keydown", handleReadingShortcuts);
    return () => window.removeEventListener("keydown", handleReadingShortcuts);
  }, [readingNode]);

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

  const ttsStatusText =
    ttsState === "loading"
      ? "Gerando audio do bloco..."
      : ttsState === "playing"
        ? "Tocando (ESPACO pausa)"
        : ttsState === "paused"
          ? "Pausado (ESPACO retoma)"
          : "Pressione ESPACO para ouvir";

  return {
    activeNodeId,
    setActiveNodeId,
    toggleNode,
    readingCtaNodeId,
    readingNode,
    readingVisible,
    openReadingMode,
    closeReadingMode,
    toggleReadingTts,
    ttsState,
    ttsStatusText,
    activeReadingSegmentIndex
  };
}
