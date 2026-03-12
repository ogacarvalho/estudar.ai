export type OrderingMode = "foundational" | "market";
export type CourseScope = "small" | "medium" | "large";
export type LessonDepth = "light" | "normal" | "deep";
export type AIProviderName = "openai" | "ollama" | "mock";

export type AISelection = {
  provider?: AIProviderName;
  model?: string;
};

export type OrderingInference = {
  mode: OrderingMode;
  confidence: number;
  rationale?: string;
};

export type IntentAnalysis = {
  normalizedPrompt: string;
  goals: string[];
  careerIntent: boolean;
  interviewIntent: boolean;
  broadTopic: boolean;
};

export type CoursePlan = {
  title: string;
  summary: string;
  orderingMode: OrderingMode;
  scope: CourseScope;
  phases: Array<{
    title: string;
    description: string;
    objective: string;
    order: number;
    estimatedDepth: LessonDepth;
    steps: Array<{
      title: string;
      description: string;
      objective: string;
      order: number;
      substeps: Array<{
        title: string;
        objective: string;
        depth: LessonDepth;
        expectedConcepts?: string[];
      }>;
    }>;
  }>;
};

export type GenerateCourseInput = {
  prompt: string;
  orderingMode?: OrderingMode;
  scope: CourseScope;
  ai?: AISelection;
};

export type CourseProgress = {
  totalSteps: number;
  completedSteps: number;
  percent: number;
};
