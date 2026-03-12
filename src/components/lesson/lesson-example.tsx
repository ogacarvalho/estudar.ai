import type { LessonContent } from "@/lib/types/lesson";

type Example = NonNullable<LessonContent["sections"][number]["example"]>;

export function LessonExample({ example }: { example: Example }) {
  return (
    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Exemplo</p>
      <p className="mt-1 text-sm font-semibold text-emerald-900">{example.title}</p>
      {example.text ? <p className="mt-2 text-sm text-emerald-900/90">{example.text}</p> : null}
      {example.code ? (
        <pre className="mt-3 overflow-x-auto rounded-lg bg-emerald-950 p-3 text-xs text-emerald-50">
          <code>{example.code}</code>
        </pre>
      ) : null}
    </div>
  );
}
