import { resolveAISelection } from "@/lib/ai/config";
import { isPhaseUnlocked } from "@/lib/course-access";
import { decideLessonDepth } from "@/lib/content-generation/decide-lesson-depth";
import { generateStructuredLesson } from "@/lib/content-generation/generate-structured-lesson";
import { loadCourseContext } from "@/lib/content-generation/load-course-context";
import { loadPhaseContext } from "@/lib/content-generation/load-phase-context";
import { loadStepContext } from "@/lib/content-generation/load-step-context";
import { prisma } from "@/lib/db/prisma";
import type { AISelection } from "@/lib/types/course";
import { validateLesson } from "@/lib/content-generation/validate-lesson";

export async function generateLesson(stepId: string, selection?: AISelection) {
  const stepLoaded = await loadStepContext(stepId);

  const unlocked = await isPhaseUnlocked(stepLoaded.phaseId);
  if (!unlocked) {
    throw new Error("Fase bloqueada. Conclua a fase anterior primeiro.");
  }

  if (stepLoaded.content?.contentJson) {
    return stepLoaded.content;
  }

  const courseContext = loadCourseContext(stepLoaded);
  const phaseContext = loadPhaseContext(stepLoaded);

  const depth = decideLessonDepth({
    courseScope: courseContext.scope,
    phaseEstimatedDepth: phaseContext.estimatedDepth,
    stepOrder: stepLoaded.order,
    totalStepsInPhase: phaseContext.stepsCount
  });

  const ai = resolveAISelection(selection);
  const generated = await generateStructuredLesson({
    ai,
    depth,
    course: {
      title: courseContext.title,
      summary: courseContext.summary,
      orderingMode: courseContext.orderingMode,
      scope: courseContext.scope
    },
    phase: {
      title: phaseContext.title,
      description: phaseContext.description,
      objective: phaseContext.objective,
      previousPhaseTitle: phaseContext.previousPhaseTitle,
      nextPhaseTitle: phaseContext.nextPhaseTitle
    },
    step: {
      title: stepLoaded.title,
      description: stepLoaded.description,
      objective: stepLoaded.objective,
      order: stepLoaded.order
    }
  });

  const lesson = validateLesson(generated.lesson);

  return prisma.stepContent.upsert({
    where: { stepId: stepLoaded.id },
    create: {
      stepId: stepLoaded.id,
      status: "ready",
      contentJson: lesson,
      contentRaw: generated.raw,
      version: 1
    },
    update: {
      status: "ready",
      contentJson: lesson,
      contentRaw: generated.raw,
      version: { increment: 1 },
      generatedAt: new Date()
    }
  });
}
