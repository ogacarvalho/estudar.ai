import type { LessonBlock, LessonContent } from "@/lib/types/lesson";

function BlockTitle({ title }: { title?: string }) {
  if (!title?.trim()) return null;
  return <h3 className="text-base font-semibold">{title}</h3>;
}

type RichPart =
  | { type: "text"; value: string }
  | { type: "code"; value: string };

function parseRichContent(content: string): RichPart[] {
  const parts: RichPart[] = [];
  const regex = /```(?:\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while (true) {
    match = regex.exec(content);
    if (!match) break;

    const textChunk = content.slice(lastIndex, match.index).trim();
    if (textChunk) {
      parts.push({ type: "text", value: textChunk });
    }

    const codeChunk = (match[1] || "").trim();
    if (codeChunk) {
      parts.push({ type: "code", value: codeChunk });
    }

    lastIndex = regex.lastIndex;
  }

  const tail = content.slice(lastIndex).trim();
  if (tail) {
    parts.push({ type: "text", value: tail });
  }

  return parts.length ? parts : [{ type: "text", value: content }];
}

function renderRichContent(input: { content: string; textClassName: string; codeClassName: string }) {
  const parts = parseRichContent(input.content);

  return (
    <div className="mt-2 space-y-3">
      {parts.map((part, index) =>
        part.type === "text" ? (
          <p key={`part-text-${index}`} className={input.textClassName}>
            {part.value}
          </p>
        ) : (
          <pre key={`part-code-${index}`} className={input.codeClassName}>
            <code>{part.value}</code>
          </pre>
        )
      )}
    </div>
  );
}

function renderBlock(block: LessonBlock, index: number) {
  if (block.type === "text") {
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]" key={`block-${index}`}>
        <BlockTitle title={block.title} />
        {renderRichContent({
          content: block.content,
          textClassName: "text-sm leading-relaxed text-zinc-700",
          codeClassName: "overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs text-zinc-100"
        })}
      </section>
    );
  }

  if (block.type === "list") {
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]" key={`block-${index}`}>
        <BlockTitle title={block.title} />
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
          {block.items.map((item, itemIndex) => (
            <li key={`block-${index}-item-${itemIndex}`}>{item}</li>
          ))}
        </ul>
      </section>
    );
  }

  if (block.type === "example") {
    const contentHasCode = block.content.includes("```");
    const shouldRenderExtraCode = Boolean(block.code?.trim()) && !contentHasCode;

    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]" key={`block-${index}`}>
        <BlockTitle title={block.title || "Exemplo"} />
        {renderRichContent({
          content: block.content,
          textClassName: "text-sm text-amber-900",
          codeClassName: "overflow-x-auto rounded-lg bg-amber-100 p-3 text-xs text-amber-950"
        })}
        {shouldRenderExtraCode ? (
          <pre className="mt-3 overflow-x-auto rounded-lg bg-amber-100 p-3 text-xs text-amber-950">
            <code>{block.code}</code>
          </pre>
        ) : null}
      </section>
    );
  }

  if (block.type === "practice") {
    return (
      <section className="rounded-2xl border border-sky-200 bg-sky-50 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]" key={`block-${index}`}>
        <BlockTitle title={block.title || "Pratica"} />
        <p className="mt-2 text-sm text-sky-900">{block.instruction}</p>
      </section>
    );
  }

  if (block.type === "tip") {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]" key={`block-${index}`}>
        <BlockTitle title={block.title || "Dica"} />
        {renderRichContent({
          content: block.content,
          textClassName: "text-sm text-emerald-900",
          codeClassName: "overflow-x-auto rounded-lg bg-emerald-100 p-3 text-xs text-emerald-950"
        })}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]" key={`block-${index}`}>
      <BlockTitle title={block.title || "Atencao"} />
      {renderRichContent({
        content: block.content,
        textClassName: "text-sm text-rose-900",
        codeClassName: "overflow-x-auto rounded-lg bg-rose-100 p-3 text-xs text-rose-950"
      })}
    </section>
  );
}

export function LessonNodeViewer({ lesson }: { lesson: LessonContent }) {
  return (
    <div className="space-y-4">
      <header className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_32px_rgba(15,23,42,0.10)]">
        <p className="text-xs uppercase tracking-wide text-muted">Subetapa</p>
        <h2 className="text-2xl font-semibold">{lesson.title}</h2>
        <p className="mt-3 text-sm text-zinc-700">{lesson.objective}</p>
      </header>

      {lesson.blocks.map((block, index) => renderBlock(block, index))}
    </div>
  );
}
