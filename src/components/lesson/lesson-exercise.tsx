import type { LessonContent } from "@/lib/types/lesson";

type Exercise = NonNullable<LessonContent["sections"][number]["exercise"]>;

export function LessonExercise({ exercise }: { exercise: Exercise }) {
  return (
    <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-sky-700">Exercicio rapido</p>
      <p className="mt-1 text-sm font-medium text-sky-900">{exercise.question}</p>
      {exercise.expectedOutcome ? (
        <p className="mt-2 text-xs text-sky-900/80">Resultado esperado: {exercise.expectedOutcome}</p>
      ) : null}
    </div>
  );
}
