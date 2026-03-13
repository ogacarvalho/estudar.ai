export type LessonNodeRecord = {
  id: string;
  title: string;
  objective: string;
  order: number;
  depth: "light" | "normal" | "deep";
  expectedConcepts: unknown;
  content: {
    id: string;
    contentJson: unknown | null;
    contentRaw: string | null;
    version: number;
    generatedAt: Date;
  } | null;
};

export type StepRecord = {
  id: string;
  phaseId: string;
  title: string;
  description: string;
  objective: string;
  order: number;
  isCompleted: boolean;
  lessonNodes: LessonNodeRecord[];
};

export type PhaseRecord = {
  id: string;
  courseId: string;
  title: string;
  description: string;
  objective: string;
  estimatedDepth: "light" | "normal" | "deep";
  order: number;
  steps: StepRecord[];
};

export type CourseRecord = {
  id: string;
  title: string;
  prompt: string;
  summary: string;
  orderingMode: "foundational" | "market";
  inferredOrderingMode: "foundational" | "market" | null;
  scope: "small" | "medium" | "large";
  status: "draft" | "active" | "completed";
  createdAt: Date;
  updatedAt: Date;
  phases: PhaseRecord[];
};

export interface CourseRepositoryPort {
  findById(courseId: string): Promise<CourseRecord | null>;
  existsById(courseId: string): Promise<boolean>;
  deleteById(courseId: string): Promise<void>;
}

