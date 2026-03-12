import type { LessonBlock, LessonContent } from "@/lib/types/lesson";

function BlockTitle({ title }: { title?: string }) {
  if (!title?.trim()) return null;
  return <h3 className="text-base font-semibold">{title}</h3>;
}

function renderBlock(block: LessonBlock, index: number) {
  if (block.type === "text") {
    return (
      <section key={`block-${index}`} className="rounded-2xl border border-zinc-200 bg-white p-5">
        <BlockTitle title={block.title} />
        <p className="mt-2 text-sm leading-relaxed text-zinc-700">{block.content}</p>
      </section>
    );
  }

  if (block.type === "list") {
    return (
      <section key={`block-${index}`} className="rounded-2xl border border-zinc-200 bg-white p-5">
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
    return (
      <section key={`block-${index}`} className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <BlockTitle title={block.title || "Exemplo"} />
        <p className="mt-2 text-sm text-amber-900">{block.content}</p>
        {block.code ? (
          <pre className="mt-3 overflow-x-auto rounded-lg bg-amber-100 p-3 text-xs text-amber-950">
            <code>{block.code}</code>
          </pre>
        ) : null}
      </section>
    );
  }

  if (block.type === "practice") {
    return (
      <section key={`block-${index}`} className="rounded-2xl border border-sky-200 bg-sky-50 p-5">
        <BlockTitle title={block.title || "Pratica"} />
        <p className="mt-2 text-sm text-sky-900">{block.instruction}</p>
      </section>
    );
  }

  if (block.type === "tip") {
    return (
      <section key={`block-${index}`} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
        <BlockTitle title={block.title || "Dica"} />
        <p className="mt-2 text-sm text-emerald-900">{block.content}</p>
      </section>
    );
  }

  return (
    <section key={`block-${index}`} className="rounded-2xl border border-rose-200 bg-rose-50 p-5">
      <BlockTitle title={block.title || "Atencao"} />
      <p className="mt-2 text-sm text-rose-900">{block.content}</p>
    </section>
  );
}

export function LessonNodeViewer({ lesson }: { lesson: LessonContent }) {
  return (
    <div className="space-y-4">
      <header className="rounded-2xl border border-zinc-200 bg-white p-5">
        <p className="text-xs uppercase tracking-wide text-muted">Subetapa</p>
        <h2 className="text-2xl font-semibold">{lesson.title}</h2>
        <p className="mt-3 text-sm text-zinc-700">{lesson.objective}</p>
      </header>

      {lesson.blocks.map((block, index) => renderBlock(block, index))}
    </div>
  );
}
