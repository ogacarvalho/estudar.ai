"use client";

import { Fragment, useState } from "react";
import { LessonExampleBlock } from "@/components/lesson/blocks/lesson-example-block";
import { LessonListBlock } from "@/components/lesson/blocks/lesson-list-block";
import { LessonPracticeBlock } from "@/components/lesson/blocks/lesson-practice-block";
import { LessonTextBlock } from "@/components/lesson/blocks/lesson-text-block";
import { LessonTipBlock } from "@/components/lesson/blocks/lesson-tip-block";
import { LessonWarningBlock } from "@/components/lesson/blocks/lesson-warning-block";
import { LessonImageCard } from "@/components/lesson/lesson-image-card";
import type { LessonBlock, LessonContent, LessonImageAsset } from "@/lib/types/lesson";

function renderBlock(block: LessonBlock) {
  if (block.type === "text") {
    return <LessonTextBlock title={block.title} content={block.content} />;
  }

  if (block.type === "list") {
    return <LessonListBlock title={block.title} items={block.items} />;
  }

  if (block.type === "example") {
    return <LessonExampleBlock title={block.title} content={block.content} code={block.code} />;
  }

  if (block.type === "practice") {
    return <LessonPracticeBlock title={block.title} instruction={block.instruction} />;
  }

  if (block.type === "tip") {
    return <LessonTipBlock title={block.title} content={block.content} />;
  }

  return <LessonWarningBlock title={block.title} content={block.content} />;
}

export function LessonNodeViewer({ lesson, imageAsset }: { lesson: LessonContent; imageAsset?: LessonImageAsset | null }) {
  const [expandedImage, setExpandedImage] = useState(false);
  const blocks = lesson.blocks;
  const firstTextBlockIndex = blocks.findIndex((block) => block.type === "text");
  const hasImage = Boolean(imageAsset?.url);

  const imageAfterBlockIndex = !hasImage
    ? -2
    : firstTextBlockIndex;

  const shouldRenderImageBeforeBlocks = hasImage && (blocks.length === 0 || imageAfterBlockIndex < 0);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="rounded-2xl bg-white p-6">
        <p className="text-xs uppercase tracking-wide text-muted">Subetapa</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">{lesson.title}</h2>
        <p className="mt-3 text-[15px] leading-7 text-zinc-700">{lesson.objective}</p>
      </header>

      {shouldRenderImageBeforeBlocks && imageAsset
        ? (
          <LessonImageCard
            imageAsset={imageAsset}
            expanded={expandedImage}
            onToggle={() => setExpandedImage((current) => !current)}
          />
        )
        : null}

      {blocks.map((block, index) => (
        <Fragment key={`block-flow-${index}`}>
          {renderBlock(block)}
          {hasImage && imageAsset && index === imageAfterBlockIndex
            ? (
              <LessonImageCard
                imageAsset={imageAsset}
                expanded={expandedImage}
                onToggle={() => setExpandedImage((current) => !current)}
              />
            )
            : null}
        </Fragment>
      ))}
    </div>
  );
}
