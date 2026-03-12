import { LessonExample } from "@/components/lesson/lesson-example";
import { LessonExercise } from "@/components/lesson/lesson-exercise";
import type { LessonContent } from "@/lib/types/lesson";

export function LessonSection({ section }: { section: LessonContent["sections"][number] }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5">
      <h3 className="text-lg font-semibold">{section.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-zinc-700">{section.explanation}</p>

      {section.bullets?.length ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-700">
          {section.bullets.map((item, idx) => (
            <li key={`${section.id}-bullet-${idx}`}>{item}</li>
          ))}
        </ul>
      ) : null}

      {section.example ? <LessonExample example={section.example} /> : null}
      {section.exercise ? <LessonExercise exercise={section.exercise} /> : null}
    </section>
  );
}
