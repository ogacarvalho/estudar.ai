import { LessonChecklist } from "@/components/lesson/lesson-checklist";
import { LessonHeader } from "@/components/lesson/lesson-header";
import { LessonSection } from "@/components/lesson/lesson-section";
import type { LessonContent } from "@/lib/types/lesson";

export function LessonRenderer({ lesson }: { lesson: LessonContent }) {
  return (
    <div className="space-y-4">
      <LessonHeader lesson={lesson} />

      {lesson.sections.map((section) => (
        <LessonSection key={section.id} section={section} />
      ))}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5">
        <h3 className="text-lg font-semibold">Resumo</h3>
        <p className="mt-2 text-sm text-zinc-700">{lesson.summary}</p>
      </section>

      <LessonChecklist checklist={lesson.checklist} />
    </div>
  );
}
