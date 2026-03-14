import type { LessonImageKind } from "@/lib/types/lesson";

export type ImageProviderName = "openai";
export type ImageQuality = "low";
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
const DEFAULT_IMAGE_MODEL = "gpt-image-1.5";
const DEFAULT_IMAGE_QUALITY: ImageQuality = "low";
const DEFAULT_IMAGE_SIZE: ImageSize = "auto";
const DEFAULT_IMAGE_OUTPUT_FORMAT: ImageOutputFormat = "webp";
const DEFAULT_IMAGE_LIMIT_PER_LESSON_NODE = 1;
const DEFAULT_IMAGE_LIMIT_PER_COURSE = 120;
const DEFAULT_IMAGE_DIMENSIONS = { width: 1024, height: 1024 } as const;

const IMAGE_DIMENSIONS_BY_SIZE: Record<ImageSize, { width: number; height: number }> = {
  auto: DEFAULT_IMAGE_DIMENSIONS,
  "1024x1024": { width: 1024, height: 1024 },
  "1024x1536": { width: 1024, height: 1536 },
  "1536x1024": { width: 1536, height: 1024 }
};

function parseImageSize(raw: string | undefined): ImageSize {
  const value = raw?.trim();
  if (value === "1024x1024" || value === "1024x1536" || value === "1536x1024") {
    return value;
  }
  return DEFAULT_IMAGE_SIZE;
}

function parseImageOutputFormat(raw: string | undefined): ImageOutputFormat {
  const value = raw?.trim();
  if (value === "png" || value === "jpeg") return value;
  return DEFAULT_IMAGE_OUTPUT_FORMAT;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function resolveImageSizeFromDimensions(input: {
  width: number;
  height: number;
  fallback: ImageSize;
}): ImageSize {
  const match = (Object.entries(IMAGE_DIMENSIONS_BY_SIZE) as Array<[ImageSize, { width: number; height: number }]>).find(
    ([, dimensions]) => dimensions.width === input.width && dimensions.height === input.height
  );
  return match?.[0] || input.fallback;
}

export const DEFAULT_IMAGE_GENERATION_CONFIG: ImageGenerationConfig = {
  provider: "openai",
  model: process.env.OPENAI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL,
  quality: DEFAULT_IMAGE_QUALITY,
  size: parseImageSize(process.env.OPENAI_IMAGE_SIZE),
  width: DEFAULT_IMAGE_DIMENSIONS.width,
  height: DEFAULT_IMAGE_DIMENSIONS.height,
  outputFormat: parseImageOutputFormat(process.env.OPENAI_IMAGE_OUTPUT_FORMAT),
  allowPhoto: process.env.LESSON_IMAGE_ALLOW_PHOTO === "1",
  maxImagesPerLessonNode: DEFAULT_IMAGE_LIMIT_PER_LESSON_NODE,
  maxImagesPerCourse: parsePositiveInt(process.env.LESSON_IMAGE_MAX_PER_COURSE, DEFAULT_IMAGE_LIMIT_PER_COURSE)
};

const configuredDimensions = IMAGE_DIMENSIONS_BY_SIZE[DEFAULT_IMAGE_GENERATION_CONFIG.size];
DEFAULT_IMAGE_GENERATION_CONFIG.width = configuredDimensions.width;
DEFAULT_IMAGE_GENERATION_CONFIG.height = configuredDimensions.height;
