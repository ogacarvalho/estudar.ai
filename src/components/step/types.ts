import type { LessonContent, LessonImageAsset } from "@/lib/types/lesson";

export type AIProviderName = "openai" | "ollama";

export type LessonNodeItem = {
  id: string;
  title: string;
  objective: string;
  order: number;
  depth: "light" | "normal" | "deep";
  expectedConcepts: string[];
  content: LessonContent | null;
  imageAsset?: LessonImageAsset | null;
};
