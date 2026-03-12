import type { LessonContent } from "@/lib/types/lesson";

export function LessonHeader({ lesson }: { lesson: LessonContent }) {
  return (
    <header className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]">
      <p className="text-xs uppercase tracking-wide text-muted">Aula</p>
      <h2 className="text-2xl font-semibold">{lesson.title}</h2>
      <p className="mt-3 text-sm text-zinc-700">{lesson.objective}</p>
    </header>
  );
}
