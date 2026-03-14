"use client";

import { useEffect, useState } from "react";
import type { LessonBlock, LessonContent, LessonImageAsset } from "@/lib/types/lesson";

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
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50" key={`block-${index}`}>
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
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50" key={`block-${index}`}>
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
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 transition-colors duration-200 hover:border-amber-300" key={`block-${index}`}>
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
      <section className="rounded-2xl border border-sky-200 bg-sky-50 p-5 transition-colors duration-200 hover:border-sky-300" key={`block-${index}`}>
        <BlockTitle title={block.title || "Pratica"} />
        <p className="mt-2 text-sm text-sky-900">{block.instruction}</p>
      </section>
    );
  }

  if (block.type === "tip") {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 transition-colors duration-200 hover:border-emerald-300" key={`block-${index}`}>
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
    <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 transition-colors duration-200 hover:border-rose-300" key={`block-${index}`}>
      <BlockTitle title={block.title || "Atencao"} />
      {renderRichContent({
        content: block.content,
        textClassName: "text-sm text-rose-900",
        codeClassName: "overflow-x-auto rounded-lg bg-rose-100 p-3 text-xs text-rose-950"
      })}
    </section>
  );
}

export function LessonNodeViewer({ lesson, imageAsset }: { lesson: LessonContent; imageAsset?: LessonImageAsset | null }) {
  const [expandedImage, setExpandedImage] = useState(false);
  const firstTextBlockIndex = lesson.blocks.findIndex((block) => block.type === "text");
  const firstTextBlock = firstTextBlockIndex >= 0 ? lesson.blocks[firstTextBlockIndex] : null;
  const hasInlineImageWithText = Boolean(imageAsset?.url) && firstTextBlockIndex >= 0;

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpandedImage(false);
      }
    }
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, []);

  return (
    <div className="space-y-4">
      <header className="rounded-2xl border border-zinc-200 bg-white p-5 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50">
        <p className="text-xs uppercase tracking-wide text-muted">Subetapa</p>
        <h2 className="mt-1 text-2xl font-semibold">{lesson.title}</h2>
        <p className="mt-3 text-sm text-zinc-700">{lesson.objective}</p>
      </header>

      {hasInlineImageWithText ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 transition-colors duration-200 hover:border-zinc-300 hover:bg-zinc-50">
          <div className="grid gap-5 md:grid-cols-[minmax(220px,320px)_1fr] md:items-start">
            <figure className="rounded-xl border border-zinc-200 bg-zinc-50 p-2">
              <button
                type="button"
                onClick={() => setExpandedImage(true)}
                className="block w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                aria-label="Expandir imagem"
              >
                <img
                  src={imageAsset!.url}
                  alt={imageAsset!.altText}
                  width={imageAsset!.width}
                  height={imageAsset!.height}
                  loading="lazy"
                  className="mx-auto block h-auto max-h-[520px] w-auto max-w-full rounded-lg object-contain"
                />
              </button>
              {imageAsset!.caption ? (
                <figcaption className="px-1 pt-2 text-xs leading-relaxed text-zinc-500">{imageAsset!.caption}</figcaption>
              ) : null}
            </figure>

            <div>
              <BlockTitle title={firstTextBlock?.title} />
              {firstTextBlock?.type === "text"
                ? renderRichContent({
                    content: firstTextBlock.content,
                    textClassName: "text-sm leading-relaxed text-zinc-700",
                    codeClassName: "overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs text-zinc-100"
                  })
                : null}
            </div>
          </div>
        </section>
      ) : null}

      {lesson.blocks
        .filter((_, index) => index !== firstTextBlockIndex || !hasInlineImageWithText)
        .map((block, index) => renderBlock(block, index))}

      {expandedImage && imageAsset?.url ? (
        <div
          className="fixed inset-0 z-[70] bg-black/80 p-4 sm:p-8"
          onClick={() => setExpandedImage(false)}
          role="presentation"
        >
          <div className="relative mx-auto flex h-full w-full max-w-6xl items-center justify-center">
            <button
              type="button"
              onClick={() => setExpandedImage(false)}
              className="absolute right-2 top-2 rounded-md bg-black/50 px-3 py-1 text-sm text-white"
            >
              Fechar
            </button>
            <img
              src={imageAsset.url}
              alt={imageAsset.altText}
              width={imageAsset.width}
              height={imageAsset.height}
              className="max-h-full max-w-full object-contain"
              onClick={(event) => event.stopPropagation()}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
