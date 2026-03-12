import { getAIProvider } from "@/lib/ai/provider";
import type { AISelection, LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

export async function generateStructuredLesson(input: {
  ai?: AISelection;
  depth: LessonDepth;
  course: {
    title: string;
    summary: string;
    orderingMode: string;
    scope: string;
  };
  phase: {
    title: string;
    description: string;
    objective: string;
    previousPhaseTitle: string | null;
    nextPhaseTitle: string | null;
  };
  step: {
    title: string;
    description: string;
    objective: string;
    order: number;
  };
  lessonNode: {
    title: string;
    objective: string;
    expectedConcepts: string[];
  };
}): Promise<{ lesson: LessonContent; raw: string }> {
  const provider = await getAIProvider(input.ai);

  const result = await provider.generateStructuredLesson({
    courseTitle: input.course.title,
    courseSummary: input.course.summary,
    orderingMode: input.course.orderingMode,
    scope: input.course.scope,
    phaseTitle: input.phase.title,
    phaseDescription: input.phase.description,
    phaseObjective: input.phase.objective,
    previousPhaseTitle: input.phase.previousPhaseTitle,
    nextPhaseTitle: input.phase.nextPhaseTitle,
    stepTitle: input.step.title,
    stepDescription: input.step.description,
    stepObjective: input.step.objective,
    lessonNodeTitle: input.lessonNode.title,
    lessonNodeObjective: input.lessonNode.objective,
    expectedConcepts: input.lessonNode.expectedConcepts,
    lessonDepth: input.depth
  });

  return {
    lesson: result.lesson,
    raw: result.raw || JSON.stringify(result.lesson)
  };
}
