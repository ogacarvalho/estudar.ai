"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { synthesizeKokoroSpeech } from "@/lib/tts/kokoro-reader";
import { labelByBlockType, toBlockReadingText, toReadingText } from "@/components/step/reading-utils";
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
  const [ttsProgress, setTtsProgress] = useState(0);

  const readingCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string>("");
  const ttsNodeIdRef = useRef<string | null>(null);
  const ttsInFlightRef = useRef(false);
  const ttsCooldownUntilRef = useRef(0);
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
        input.onError(error instanceof Error ? error.message : "Falha ao gerar audio.");
      }
      setTtsState("idle");
    } finally {
      if (ttsAbortRef.current) {
        ttsAbortRef.current = null;
      }
      ttsInFlightRef.current = false;
    }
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
      ? "Gerando audio..."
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
