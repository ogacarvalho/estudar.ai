import type { LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

export type GenerationStatus = "idle" | "running" | "succeeded" | "failed";

export type StepForSubsteps = {
  id: string;
  title: string;
  description: string;
  objective: string;
  order: number;
  phaseId: string;
  substepsGenerationStatus: GenerationStatus;
  substepsGenerationError: string | null;
  substepsGenerationAt: Date | null;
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
  contentGenerationStatus: GenerationStatus;
  contentGenerationError: string | null;
  contentGenerationAt: Date | null;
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
  tryStartSubstepsGeneration(stepId: string): Promise<boolean>;
  markSubstepsGenerationSucceeded(stepId: string): Promise<void>;
  markSubstepsGenerationFailed(stepId: string, errorMessage: string): Promise<void>;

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
  tryStartLessonContentGeneration(nodeId: string): Promise<boolean>;
  markLessonContentGenerationSucceeded(nodeId: string): Promise<void>;
  markLessonContentGenerationFailed(nodeId: string, errorMessage: string): Promise<void>;

  findStepForCompletion(stepId: string): Promise<{
    id: string;
    phaseId: string;
    isCompleted: boolean;
    lessonNodes: Array<{ id: string; content: { id: string } | null }>;
    phase: {
      id: string;
      course: {
        id: string;
        phases: Array<{
          id: string;
          order: number;
          steps: Array<{ isCompleted: boolean }>;
        }>;
      };
    };
  } | null>;
  markStepCompleted(stepId: string): Promise<{
    id: string;
    phaseId: string;
    title: string;
    description: string;
    objective: string;
    order: number;
    isCompleted: boolean;
  }>;
}
