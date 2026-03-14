import { RichContent } from "@/components/lesson/rich-content";

type LessonWarningBlockProps = {
  title?: string;
  content: string;
};

export function LessonWarningBlock({ title, content }: LessonWarningBlockProps) {
  return (
    <section className="rounded-2xl bg-rose-50 p-6">
      <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title?.trim() || "Atencao"}</h3>
      <RichContent
        content={content}
        textClassName="text-[15px] leading-7 text-rose-900"
        codeClassName="overflow-x-auto rounded-lg bg-rose-100 p-3 text-xs text-rose-950"
      />
    </section>
  );
}
