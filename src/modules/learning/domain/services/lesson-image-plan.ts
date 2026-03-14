import type { LessonImagePlan } from "@/lib/types/lesson";

export const EMPTY_LESSON_IMAGE_PLAN: LessonImagePlan = {
  shouldGenerate: false,
  kind: "none",
  prompt: "",
  altText: "",
  caption: null
};

export function normalizeLessonImagePlan(input: unknown): LessonImagePlan {
  if (!input || typeof input !== "object") {
    return EMPTY_LESSON_IMAGE_PLAN;
  }

  const payload = input as Record<string, unknown>;
  const kind = String(payload.kind || "none").trim();
  return {
    shouldGenerate: payload.shouldGenerate === true && (kind === "photo" || kind === "illustration"),
    kind: kind === "photo" || kind === "illustration" ? kind : "none",
    prompt: String(payload.prompt || "").trim().slice(0, 450),
    altText: String(payload.altText || "").trim().slice(0, 240),
    caption: String(payload.caption || "").trim() || null
  };
}
