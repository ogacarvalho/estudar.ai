"use client";

import type { CourseScope } from "@/lib/types/course";

type Props = {
  value: CourseScope;
  onChange: (value: CourseScope) => void;
};

const scopes: Array<{ value: CourseScope; label: string; description: string }> = [
  {
    value: "small",
    label: "Pequeno",
    description: "Trilha curta para objetivo mais direto"
  },
  {
    value: "medium",
    label: "Medio",
    description: "Equilibrio entre profundidade e tempo"
  },
  {
    value: "large",
    label: "Grande",
    description: "Roadmap amplo com maior cobertura"
  }
];

export function ScopeSelector({ value, onChange }: Props) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-zinc-700">Tamanho do curso</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {scopes.map((scope) => (
          <button
            type="button"
            key={scope.value}
            onClick={() => onChange(scope.value)}
            className={`rounded-xl border p-4 text-left transition ${
              value === scope.value
                ? "border-accent bg-teal-50 shadow-sm"
                : "border-zinc-200 bg-white hover:border-zinc-300"
            }`}
          >
            <p className="text-sm font-semibold">{scope.label}</p>
            <p className="mt-1 text-sm text-muted">{scope.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
