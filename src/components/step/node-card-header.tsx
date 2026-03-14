import type { MouseEvent, ReactNode } from "react";

export type NodeCardHeaderProps = {
  title: string;
  hasContent: boolean;
  isActive: boolean;
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
  action?: ReactNode;
};

export function NodeCardHeader({
  title,
  hasContent,
  isActive,
  onToggle,
  action
}: NodeCardHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left" aria-expanded={isActive}>
        <div className="flex items-center gap-2">
          <h2 className="truncate text-lg font-semibold">{title}</h2>
          {hasContent ? (
            <span className={`text-sm font-semibold text-zinc-500 transition-transform duration-300 ${isActive ? "rotate-90" : ""}`}>
              ›
            </span>
          ) : null}
        </div>
      </button>

      {action ?? null}
    </div>
  );
}
