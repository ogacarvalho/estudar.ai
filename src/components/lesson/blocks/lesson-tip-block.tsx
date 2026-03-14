import { RichContent } from "@/components/lesson/rich-content";

type LessonTipBlockProps = {
  title?: string;
  content: string;
};

export function LessonTipBlock({ title, content }: LessonTipBlockProps) {
  return (
    <section className="rounded-2xl bg-emerald-50 p-6">
      <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title?.trim() || "Dica"}</h3>
      <RichContent
        content={content}
        textClassName="text-[15px] leading-7 text-emerald-900"
        codeClassName="overflow-x-auto rounded-lg bg-emerald-100 p-3 text-xs text-emerald-950"
      />
    </section>
  );
}
