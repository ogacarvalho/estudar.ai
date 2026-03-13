"use client";

import { useEffect, useState } from "react";

type Props = {
  completed: number;
  total: number;
  percent: number;
};

export function ProgressBar({ completed, total, percent }: Props) {
  const [animatedPercent, setAnimatedPercent] = useState(0);

  useEffect(() => {
    setAnimatedPercent(0);
    const timeoutId = window.setTimeout(() => {
      setAnimatedPercent(percent);
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [percent]);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)]">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium">Progresso do curso</span>
        <span className="text-muted">
          {completed}/{total} etapas ({animatedPercent}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width] duration-[1400ms] ease-out"
          style={{ width: `${animatedPercent}%` }}
        />
      </div>
    </div>
  );
}
