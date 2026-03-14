import { DEFAULT_IMAGE_KIND } from "@/lib/ai/image-config";
import type { LessonImageKind } from "@/lib/types/lesson";

type Input = {
  plan: {
    shouldGenerate: boolean;
    kind: LessonImageKind;
  };
  allowPhoto: boolean;
};

export type ImageGenerationDecision = {
  shouldGenerate: boolean;
  reason: string;
  kind: Exclude<LessonImageKind, "none">;
};

function normalizeKind(kind: LessonImageKind, allowPhoto: boolean): Exclude<LessonImageKind, "none"> {
  if (kind === "illustration") return "illustration";
  if (kind === "photo") return allowPhoto ? "photo" : "illustration";
  return DEFAULT_IMAGE_KIND;
}

export function decideImageGeneration(input: Input): ImageGenerationDecision {
  if (!input.plan.shouldGenerate || input.plan.kind === "none") {
    return { shouldGenerate: false, reason: "plan_disabled", kind: DEFAULT_IMAGE_KIND };
  }

  const preferredKind = normalizeKind(input.plan.kind, input.allowPhoto);

  return { shouldGenerate: true, reason: "approved", kind: preferredKind };
}
