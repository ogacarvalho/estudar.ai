"use client";

import { Fragment, useEffect, useRef, useState, type RefObject } from "react";
import type { LessonBlock, LessonContent, LessonImageAsset } from "@/lib/types/lesson";

function BlockTitle({ title }: { title?: string }) {
  if (!title?.trim()) return null;
  return <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{title}</h3>;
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
      <section className="rounded-2xl bg-white p-6" key={`block-${index}`}>
        <BlockTitle title={block.title} />
        {renderRichContent({
          content: block.content,
          textClassName: "text-[15px] leading-7 text-zinc-800",
          codeClassName: "overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs text-zinc-100"
        })}
      </section>
    );
  }

  if (block.type === "list") {
    return (
      <section className="rounded-2xl bg-white p-6" key={`block-${index}`}>
        <BlockTitle title={block.title} />
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-7 text-zinc-800">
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
      <section className="rounded-2xl bg-amber-50 p-6" key={`block-${index}`}>
        <BlockTitle title={block.title || "Exemplo"} />
        {renderRichContent({
          content: block.content,
          textClassName: "text-[15px] leading-7 text-amber-900",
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
      <section className="rounded-2xl bg-sky-50 p-6" key={`block-${index}`}>
        <BlockTitle title={block.title || "Pratica"} />
        <p className="mt-3 text-[15px] leading-7 text-sky-900">{block.instruction}</p>
      </section>
    );
  }

  if (block.type === "tip") {
    return (
      <section className="rounded-2xl bg-emerald-50 p-6" key={`block-${index}`}>
        <BlockTitle title={block.title || "Dica"} />
        {renderRichContent({
          content: block.content,
          textClassName: "text-[15px] leading-7 text-emerald-900",
          codeClassName: "overflow-x-auto rounded-lg bg-emerald-100 p-3 text-xs text-emerald-950"
        })}
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-rose-50 p-6" key={`block-${index}`}>
      <BlockTitle title={block.title || "Atencao"} />
      {renderRichContent({
        content: block.content,
        textClassName: "text-[15px] leading-7 text-rose-900",
        codeClassName: "overflow-x-auto rounded-lg bg-rose-100 p-3 text-xs text-rose-950"
      })}
    </section>
  );
}

function renderInlineImage(
  imageAsset: LessonImageAsset,
  mode: "hero" | "diagram",
  expanded: boolean,
  onToggle: () => void,
  containerRef: RefObject<HTMLElement | null>
) {
  return (
    <figure ref={containerRef} className="rounded-2xl bg-white p-3 sm:p-4">
      <button
        type="button"
        onClick={onToggle}
        className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
        aria-label={expanded ? "Recolher imagem" : "Expandir imagem"}
      >
        <img
          src={imageAsset.url}
          alt={imageAsset.altText}
          width={imageAsset.width}
          height={imageAsset.height}
          loading="lazy"
          className={`mx-auto block w-full rounded-xl object-cover transition-[max-height,transform] duration-300 ease-out ${
            expanded
              ? "max-h-[86vh] sm:max-h-[88vh]"
              : mode === "hero"
                ? "max-h-[460px] sm:max-h-[540px]"
                : "max-h-[360px] sm:max-h-[420px]"
          }`}
        />
      </button>
      {imageAsset.caption ? (
        <figcaption className="px-1 pt-2 text-xs leading-relaxed text-zinc-500">{imageAsset.caption}</figcaption>
      ) : null}
    </figure>
  );
}

export function LessonNodeViewer({ lesson, imageAsset }: { lesson: LessonContent; imageAsset?: LessonImageAsset | null }) {
  const [expandedImage, setExpandedImage] = useState(false);
  const imageContainerRef = useRef<HTMLElement | null>(null);
  const blocks = lesson.blocks;
  const firstTextBlockIndex = blocks.findIndex((block) => block.type === "text");
  const firstExampleBlockIndex = blocks.findIndex((block) => block.type === "example");
  const imageKind = (imageAsset as { kind?: string } | null | undefined)?.kind || "none";
  const hasImage = Boolean(imageAsset?.url);
  const isDiagram = imageKind === "diagram";

  const imageAfterBlockIndex = !hasImage
    ? -2
    : isDiagram
      ? (firstExampleBlockIndex >= 0 ? firstExampleBlockIndex : firstTextBlockIndex >= 0 ? firstTextBlockIndex : 0)
      : firstTextBlockIndex;

  const shouldRenderImageBeforeBlocks = hasImage && (blocks.length === 0 || imageAfterBlockIndex < 0);

  useEffect(() => {
    if (!expandedImage) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (imageContainerRef.current?.contains(target)) return;
      setExpandedImage(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [expandedImage]);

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
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="rounded-2xl bg-white p-6">
        <p className="text-xs uppercase tracking-wide text-muted">Subetapa</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">{lesson.title}</h2>
        <p className="mt-3 text-[15px] leading-7 text-zinc-700">{lesson.objective}</p>
      </header>

      {shouldRenderImageBeforeBlocks && imageAsset
        ? renderInlineImage(
            imageAsset,
            isDiagram ? "diagram" : "hero",
            expandedImage,
            () => setExpandedImage((current) => !current),
            imageContainerRef
          )
        : null}

      {blocks.map((block, index) => (
        <Fragment key={`block-flow-${index}`}>
          {renderBlock(block, index)}
          {hasImage && imageAsset && index === imageAfterBlockIndex
            ? renderInlineImage(
                imageAsset,
                isDiagram ? "diagram" : "hero",
                expandedImage,
                () => setExpandedImage((current) => !current),
                imageContainerRef
              )
            : null}
        </Fragment>
      ))}
    </div>
  );
}
