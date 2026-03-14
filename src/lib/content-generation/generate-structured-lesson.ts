import { getAIProvider } from "@/lib/ai/provider";
import type { AISelection, LessonDepth } from "@/lib/types/course";
import type { LessonContent, LessonImagePlan } from "@/lib/types/lesson";

export async function generateStructuredLesson(input: {
  ai?: AISelection;
  depth: LessonDepth;
  course: {
    title: string;
  };
  phase: {
    title: string;
  };
  step: {
    title: string;
  };
  lessonNode: {
    title: string;
    objective: string;
    expectedConcepts: string[];
  };
}): Promise<{ lesson: LessonContent; imagePlan?: LessonImagePlan; raw: string }> {
  const provider = await getAIProvider(input.ai);

  const result = await provider.generateStructuredLesson({
    courseTitle: input.course.title,
    phaseTitle: input.phase.title,
    stepTitle: input.step.title,
    lessonNodeTitle: input.lessonNode.title,
    lessonNodeObjective: input.lessonNode.objective,
    expectedConcepts: input.lessonNode.expectedConcepts,
    lessonDepth: input.depth
  });

  return {
    lesson: result.lesson,
    imagePlan: result.imagePlan,
    raw: result.raw || JSON.stringify(result.lesson)
  };
}
