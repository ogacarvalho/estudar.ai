"use client";

import type { OrderingMode } from "@/lib/types/course";

export type OrderingModeChoice = OrderingMode | "auto";

type Props = {
  value: OrderingModeChoice;
  onChange: (value: OrderingModeChoice) => void;
};

const modes: Array<{ value: OrderingModeChoice; label: string; description: string }> = [
  {
    value: "auto",
    label: "Automatico",
    description: "IA decide entre base solida e mercado"
  },
  {
    value: "foundational",
    label: "Base solida",
    description: "Progressao do basico ao avancado"
  },
  {
    value: "market",
    label: "Mercado de trabalho",
    description: "Aplicacao pratica e profissional mais cedo"
  }
];

export function OrderingModeSelector({ value, onChange }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {modes.map((mode) => (
        <button
          type="button"
          key={mode.value}
          onClick={() => onChange(mode.value)}
          className={`rounded-xl border p-4 text-left transition ${
            value === mode.value
              ? "border-accent bg-teal-50 shadow-sm"
              : "border-zinc-200 bg-white hover:border-zinc-300"
          }`}
        >
          <p className="text-sm font-semibold">{mode.label}</p>
          <p className="mt-1 text-sm text-muted">{mode.description}</p>
        </button>
      ))}
    </div>
  );
}
