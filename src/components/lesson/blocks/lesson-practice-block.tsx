type LessonPracticeBlockProps = {
  title?: string;
  instruction: string;
};

export function LessonPracticeBlock({ title, instruction }: LessonPracticeBlockProps) {
  return (
    <section className="rounded-2xl bg-sky-50 p-6">
      <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title?.trim() || "Pratica"}</h3>
      <p className="mt-3 text-[15px] leading-7 text-sky-900">{instruction}</p>
    </section>
  );
}
