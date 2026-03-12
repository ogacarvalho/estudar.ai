import { resolveAISelection } from "@/lib/ai/config";
import { isPhaseUnlocked } from "@/lib/course-access";
import { generateStructuredLesson } from "@/lib/content-generation/generate-structured-lesson";
import { loadLessonNodeContext } from "@/lib/content-generation/load-lesson-node-context";
import { validateLesson } from "@/lib/content-generation/validate-lesson";
import { prisma } from "@/lib/db/prisma";
import type { AISelection } from "@/lib/types/course";

const CONTENT_DETAIL_LEVEL = "deep" as const;
const inFlightLessonNodeGeneration = new Map<
  string,
  Promise<Awaited<ReturnType<typeof generateLessonNodeInternal>>>
>();

function parseExpectedConcepts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

async function generateLessonNodeInternal(nodeId: string, selection?: AISelection) {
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
  const expectedConcepts = parseExpectedConcepts(node.expectedConcepts);

  const ai = resolveAISelection(selection);
  const generated = await generateStructuredLesson({
    ai,
    depth: CONTENT_DETAIL_LEVEL,
    course: {
      title: course.title
    },
    phase: {
      title: phase.title
    },
    step: {
      title: node.step.title
    },
    lessonNode: {
      title: node.title,
      objective: node.objective,
      expectedConcepts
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

export async function generateLessonNode(nodeId: string, selection?: AISelection) {
  const inFlight = inFlightLessonNodeGeneration.get(nodeId);
  if (inFlight) {
    console.log(`[LESSON_NODE][DEDUP_HIT] nodeId=${nodeId}`);
    return inFlight;
  }

  const task = generateLessonNodeInternal(nodeId, selection).finally(() => {
    inFlightLessonNodeGeneration.delete(nodeId);
  });

  inFlightLessonNodeGeneration.set(nodeId, task);
  return task;
}
