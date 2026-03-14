import type { LessonImageKind } from "@/lib/types/lesson";

export type ImageProviderName = "openai";
export type ImageQuality = "low" | "medium";
export type ImageOutputFormat = "webp" | "png" | "jpeg";
export type ImageSize = "auto" | "1024x1024" | "1024x1536" | "1536x1024";

export type ImageGenerationConfig = {
  provider: ImageProviderName;
  model: string;
  quality: ImageQuality;
  size: ImageSize;
  width: number;
  height: number;
  outputFormat: ImageOutputFormat;
  allowPhoto: boolean;
  maxImagesPerLessonNode: number;
  maxImagesPerCourse: number;
};

export const DEFAULT_IMAGE_KIND: Exclude<LessonImageKind, "none"> = "illustration";

export const DEFAULT_IMAGE_GENERATION_CONFIG: ImageGenerationConfig = {
  provider: "openai",
  model: process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-1.5",
  quality: (process.env.OPENAI_IMAGE_QUALITY?.trim() === "medium" ? "medium" : "low"),
  size:
    process.env.OPENAI_IMAGE_SIZE?.trim() === "1024x1024"
      ? "1024x1024"
      : process.env.OPENAI_IMAGE_SIZE?.trim() === "1024x1536"
        ? "1024x1536"
        : process.env.OPENAI_IMAGE_SIZE?.trim() === "1536x1024"
          ? "1536x1024"
          : "auto",
  width: 1024,
  height: 1024,
  outputFormat:
    process.env.OPENAI_IMAGE_OUTPUT_FORMAT?.trim() === "png"
      ? "png"
      : process.env.OPENAI_IMAGE_OUTPUT_FORMAT?.trim() === "jpeg"
        ? "jpeg"
        : "webp",
  allowPhoto: process.env.LESSON_IMAGE_ALLOW_PHOTO === "1",
  maxImagesPerLessonNode: 1,
  maxImagesPerCourse: Number(process.env.LESSON_IMAGE_MAX_PER_COURSE || 120)
};

if (DEFAULT_IMAGE_GENERATION_CONFIG.size === "1024x1536") {
  DEFAULT_IMAGE_GENERATION_CONFIG.width = 1024;
  DEFAULT_IMAGE_GENERATION_CONFIG.height = 1536;
} else if (DEFAULT_IMAGE_GENERATION_CONFIG.size === "1536x1024") {
  DEFAULT_IMAGE_GENERATION_CONFIG.width = 1536;
  DEFAULT_IMAGE_GENERATION_CONFIG.height = 1024;
}
