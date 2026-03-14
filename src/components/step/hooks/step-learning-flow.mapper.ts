import type { LessonContent, LessonImageAsset } from "@/lib/types/lesson";
import type { LessonNodeItem } from "@/components/step/types";

export function mergeGeneratedNodeData(input: {
  node: LessonNodeItem;
  targetNodeId: string;
  content: LessonContent | null;
  imageAsset?: LessonImageAsset | null;
}): LessonNodeItem {
  if (input.node.id !== input.targetNodeId) return input.node;

  return {
    ...input.node,
    content: input.content,
    imageAsset: input.imageAsset ?? input.node.imageAsset ?? null
  };
}
