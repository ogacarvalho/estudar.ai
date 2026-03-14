"use client";

import type { CourseScope } from "@/lib/types/course";

type Props = {
  value: CourseScope;
  onChange: (value: CourseScope) => void;
  disabled?: boolean;
};

const scopes: Array<{ value: CourseScope; label: string }> = [
  {
    value: "small",
    label: "Pequeno"
  },
  {
    value: "medium",
    label: "Medio"
  },
  {
    value: "large",
    label: "Grande"
  }
];

export function ScopeSelector({ value, onChange, disabled = false }: Props) {
  return (
    <div className="flex items-center gap-1">
      {scopes.map((scope) => (
        <button
          type="button"
          key={scope.value}
          onClick={() => onChange(scope.value)}
          disabled={disabled}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
            value === scope.value
              ? "bg-ink text-white shadow-[0_8px_16px_rgba(15,23,42,0.20)]"
              : "text-zinc-600 hover:bg-zinc-100"
          }`}
        >
          {scope.label}
        </button>
      ))}
    </div>
  );
}
