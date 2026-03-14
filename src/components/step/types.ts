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

export type StepViewerProps = {
  stepId: string;
  courseId: string;
  aiProvider: AIProviderName;
  aiModel: string;
  title: string;
  description: string;
  lessonNodes: LessonNodeItem[];
  isCompleted: boolean;
  isUnlocked: boolean;
};
