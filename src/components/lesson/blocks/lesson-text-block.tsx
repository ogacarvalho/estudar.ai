import { RichContent } from "@/components/lesson/rich-content";

type LessonTextBlockProps = {
  title?: string;
  content: string;
};

export function LessonTextBlock({ title, content }: LessonTextBlockProps) {
  return (
    <section className="rounded-2xl bg-white p-6">
      {title?.trim() ? <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title}</h3> : null}
      <RichContent
        content={content}
        textClassName="text-[15px] leading-7 text-zinc-800"
        codeClassName="overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs text-zinc-100"
      />
    </section>
  );
}
