import type { LessonImageKind } from "@/lib/types/lesson";

export type ImageGenerationInput = {
  prompt: string;
  kind: Exclude<LessonImageKind, "none">;
  model: string;
  quality: "low" | "medium";
  width: number;
  height: number;
};

export type ImageGenerationOutput = {
  bytes: Uint8Array;
  mimeType: string;
};

export interface ImageGenerationPort {
  generateImage(input: ImageGenerationInput): Promise<ImageGenerationOutput>;
}
