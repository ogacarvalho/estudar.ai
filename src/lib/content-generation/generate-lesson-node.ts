import { resolveAISelection } from "@/lib/ai/config";
import { isPhaseUnlocked } from "@/lib/course-access";
import { generateStructuredLesson } from "@/lib/content-generation/generate-structured-lesson";
import { loadLessonNodeContext } from "@/lib/content-generation/load-lesson-node-context";
import { validateLesson } from "@/lib/content-generation/validate-lesson";
import { prisma } from "@/lib/db/prisma";
import type { AISelection } from "@/lib/types/course";

function parseExpectedConcepts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

export async function generateLessonNode(nodeId: string, selection?: AISelection) {
  const node = await loadLessonNodeContext(nodeId);

  const unlocked = await isPhaseUnlocked(node.step.phaseId);
  if (!unlocked) {
    throw new Error("Fase bloqueada. Conclua a fase anterior primeiro.");
  }

  if (node.content?.contentJson) {
    return node.content;
  }

  const phase = node.step.phase;
  const course = phase.course;
  const previousPhase = course.phases.find((item) => item.order === phase.order - 1) || null;
  const nextPhase = course.phases.find((item) => item.order === phase.order + 1) || null;

  const ai = resolveAISelection(selection);
  const generated = await generateStructuredLesson({
    ai,
    depth: node.depth,
    course: {
      title: course.title,
      summary: course.summary,
      orderingMode: course.orderingMode,
      scope: course.scope
    },
    phase: {
      title: phase.title,
      description: phase.description,
      objective: phase.objective,
      previousPhaseTitle: previousPhase?.title || null,
      nextPhaseTitle: nextPhase?.title || null
    },
    step: {
      title: node.step.title,
      description: node.step.description,
      objective: node.step.objective,
      order: node.step.order
    },
    lessonNode: {
      title: node.title,
      objective: node.objective,
      expectedConcepts: parseExpectedConcepts(node.expectedConcepts)
    }
  });

  const lesson = validateLesson(generated.lesson);

  return prisma.lessonContent.upsert({
    where: { lessonNodeId: node.id },
    create: {
      lessonNodeId: node.id,
      contentJson: lesson,
      contentRaw: generated.raw,
      version: 1
    },
    update: {
      contentJson: lesson,
      contentRaw: generated.raw,
      version: { increment: 1 },
      generatedAt: new Date()
    }
  });
}
