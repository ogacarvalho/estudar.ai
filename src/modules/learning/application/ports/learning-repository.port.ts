import type { LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

export type StepForSubsteps = {
  id: string;
  title: string;
  description: string;
  objective: string;
  order: number;
  phaseId: string;
  lessonNodes: Array<{
    id: string;
    title: string;
    objective: string;
    order: number;
    depth: LessonDepth;
    expectedConcepts: unknown;
    content: {
      id: string;
      contentJson: unknown | null;
      contentRaw: string | null;
      version: number;
      generatedAt: Date;
    } | null;
  }>;
  phase: {
    id: string;
    title: string;
    description: string;
    objective: string;
    order: number;
    estimatedDepth: LessonDepth;
    course: {
      id: string;
      title: string;
      summary: string;
      orderingMode: "foundational" | "market";
      scope: "small" | "medium" | "large";
      phases: Array<{
        id: string;
        order: number;
        steps: Array<{ isCompleted: boolean }>;
      }>;
    };
  };
};

export type LessonNodeForContent = {
  id: string;
  title: string;
  objective: string;
  depth: LessonDepth;
  expectedConcepts: unknown;
  content: {
    id: string;
    contentJson: unknown | null;
    contentRaw: string | null;
    version: number;
    generatedAt: Date;
  } | null;
  step: {
    id: string;
    title: string;
    phaseId: string;
    phase: {
      id: string;
      title: string;
      course: {
        id: string;
        title: string;
        phases: Array<{
          id: string;
          order: number;
          steps: Array<{ isCompleted: boolean }>;
        }>;
      };
    };
  };
};

export interface LearningRepositoryPort {
  findStepForSubsteps(stepId: string): Promise<StepForSubsteps | null>;
  upsertLessonNodes(
    stepId: string,
    nodes: Array<{
      title: string;
      objective: string;
      depth: LessonDepth;
      expectedConcepts: string[];
      order: number;
    }>
  ): Promise<void>;
  listLessonNodesByStepId(stepId: string): Promise<StepForSubsteps["lessonNodes"]>;

  findLessonNodeForContent(nodeId: string): Promise<LessonNodeForContent | null>;
  upsertLessonContent(input: {
    lessonNodeId: string;
    lesson: LessonContent;
    raw: string;
  }): Promise<{
    id: string;
    lessonNodeId: string;
    contentJson: LessonContent;
    contentRaw: string | null;
    version: number;
    generatedAt: Date;
  }>;
}

