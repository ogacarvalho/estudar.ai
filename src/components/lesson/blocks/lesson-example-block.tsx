import { RichContent } from "@/components/lesson/rich-content";

type LessonExampleBlockProps = {
  title?: string;
  content: string;
  code?: string;
};

export function LessonExampleBlock({ title, content, code }: LessonExampleBlockProps) {
  const contentHasCode = content.includes("```");
  const shouldRenderExtraCode = Boolean(code?.trim()) && !contentHasCode;

  return (
    <section className="rounded-2xl bg-amber-50 p-6">
      <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title?.trim() || "Exemplo"}</h3>
      <RichContent
        content={content}
        textClassName="text-[15px] leading-7 text-amber-900"
        codeClassName="overflow-x-auto rounded-lg bg-amber-100 p-3 text-xs text-amber-950"
      />
      {shouldRenderExtraCode ? (
        <pre className="mt-3 overflow-x-auto rounded-lg bg-amber-100 p-3 text-xs text-amber-950">
          <code>{code}</code>
        </pre>
      ) : null}
    </section>
  );
}
