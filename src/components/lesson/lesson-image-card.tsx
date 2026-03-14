import type { LessonImageAsset } from "@/lib/types/lesson";

type LessonImageCardProps = {
  imageAsset: LessonImageAsset;
  expanded: boolean;
  onToggle: () => void;
};

export function LessonImageCard({ imageAsset, expanded, onToggle }: LessonImageCardProps) {
  return (
    <figure className="rounded-2xl bg-white p-3 sm:p-4">
      <button
        type="button"
        onClick={onToggle}
        className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
        aria-label={expanded ? "Recolher imagem" : "Expandir imagem"}
      >
        <img
          src={imageAsset.url}
          alt={imageAsset.altText}
          width={imageAsset.width}
          height={imageAsset.height}
          loading="lazy"
          className={`mx-auto block w-full rounded-xl object-cover transition-[max-height,transform] duration-500 ease-in-out ${
            expanded ? "max-h-[86vh] sm:max-h-[88vh]" : "max-h-[460px] sm:max-h-[540px]"
          }`}
        />
      </button>
      {imageAsset.caption ? (
        <figcaption className="px-1 pt-2 text-xs leading-relaxed text-zinc-500">{imageAsset.caption}</figcaption>
      ) : null}
    </figure>
  );
}
