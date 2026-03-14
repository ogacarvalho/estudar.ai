type LessonListBlockProps = {
  title?: string;
  items: string[];
};

export function LessonListBlock({ title, items }: LessonListBlockProps) {
  return (
    <section className="rounded-2xl bg-white p-6">
      {title?.trim() ? <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title}</h3> : null}
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-7 text-zinc-800">
        {items.map((item, itemIndex) => (
          <li key={`lesson-list-item-${itemIndex}`}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
