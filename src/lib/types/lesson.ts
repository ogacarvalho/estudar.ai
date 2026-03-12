export type LessonContent = {
  title: string;
  objective: string;
  introduction: string;
  sections: Array<{
    id: string;
    title: string;
    explanation: string;
    bullets?: string[];
    example?: {
      title: string;
      code?: string;
      text?: string;
    };
    exercise?: {
      question: string;
      expectedOutcome?: string;
    };
  }>;
  summary: string;
  checklist: string[];
};
