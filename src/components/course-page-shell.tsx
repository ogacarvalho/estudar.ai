"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PhaseList } from "@/components/phase-list";
import { ProgressBar } from "@/components/progress-bar";
import { FOCUS_MODE_EVENT, FOCUS_MODE_STORAGE_KEY, readFocusMode } from "@/lib/focus-mode";

type PhaseStep = {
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
  steps: PhaseStep[];
};

type Props = {
  courseId: string;
  courseTitle: string;
  courseSummary: string;
  phases: PhaseItem[];
  progress: {
    completedSteps: number;
    totalSteps: number;
    percent: number;
  };
};

export function CoursePageShell({ courseId, courseTitle, courseSummary, phases, progress }: Props) {
  const [focusMode, setFocusMode] = useState(false);
  const [activePhaseId, setActivePhaseId] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const focusActive = useMemo(() => focusMode && Boolean(activePhaseId), [focusMode, activePhaseId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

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

  const blurClass = focusActive ? "blur-sm opacity-35" : "";

  return (
    <div
      className={`space-y-6 transition-all duration-300 ease-out ${
        isMounted ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
      }`}
    >
      <div className={blurClass}>
        <Link href="/" className="text-sm text-muted hover:text-ink">
          ← Voltar para novo curso
        </Link>
      </div>

      <header
        className={`rounded-2xl border border-zinc-200 bg-white p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)] ${blurClass}`}
      >
        <h1 className="text-3xl font-semibold">{courseTitle}</h1>
        <p className="mt-3 text-sm text-muted">{courseSummary}</p>
      </header>

      <div className={blurClass}>
        <ProgressBar
          completed={progress.completedSteps}
          total={progress.totalSteps}
          percent={progress.percent}
        />
      </div>

      <PhaseList
        courseId={courseId}
        phases={phases}
        focusMode={focusMode}
        onActivePhaseChange={setActivePhaseId}
      />
    </div>
  );
}
