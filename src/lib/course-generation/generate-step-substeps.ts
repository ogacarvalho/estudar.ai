import { getAIProvider } from "@/lib/ai/provider";
import { isPhaseUnlocked } from "@/lib/course-access";
import { prisma } from "@/lib/db/prisma";
import type { LessonDepth } from "@/lib/types/course";

const SUBSTEPS_AI = {
  provider: "openai" as const,
  model: "gpt-5"
};

type GeneratedSubstep = {
  title: string;
  objective: string;
  depth: LessonDepth;
  expectedConcepts: string[];
};

const inFlightSubstepsGeneration = new Map<string, Promise<Awaited<ReturnType<typeof generateStepSubstepsInternal>>>>();

function normalizeDepth(value: unknown, fallback: LessonDepth): LessonDepth {
  if (value === "light" || value === "normal" || value === "deep") return value;
  return fallback;
}

function normalizeSubsteps(input: {
  phaseOrder: number;
  stepOrder: number;
  fallbackDepth: LessonDepth;
  raw: Array<{ title: string; objective: string; depth: LessonDepth; expectedConcepts?: string[] }>;
}): GeneratedSubstep[] {
  const normalized = (Array.isArray(input.raw) ? input.raw : []).map((item, index) => ({
    title: String(item.title || "").trim() || `Subetapa ${input.phaseOrder}.${input.stepOrder}.${index + 1}`,
    objective: String(item.objective || "").trim() || "Aplicar o conceito central desta subetapa.",
    depth: normalizeDepth(item.depth, input.fallbackDepth),
    expectedConcepts: Array.isArray(item.expectedConcepts)
      ? item.expectedConcepts.map((concept) => String(concept).trim()).filter(Boolean)
      : []
  }));

  while (normalized.length < 3) {
    const order = normalized.length + 1;
    normalized.push({
      title: `Subetapa ${input.phaseOrder}.${input.stepOrder}.${order}`,
      objective: "Compreender e praticar um conceito central da etapa.",
      depth: order === 3 ? "deep" : "normal",
      expectedConcepts: []
    });
  }

  return normalized.slice(0, 6);
}

async function generateStepSubstepsInternal(stepId: string) {
  console.log(`[SUBSTEPS][REQUEST][STEP_ID] ${stepId}`);

  const step = await prisma.step.findUnique({
    where: { id: stepId },
    include: {
      lessonNodes: {
        orderBy: { order: "asc" },
        include: { content: true }
      },
      phase: {
        include: {
          course: true
        }
      }
    }
  });

  if (!step) {
    throw new Error("Etapa nao encontrada.");
  }

  const unlocked = await isPhaseUnlocked(step.phaseId);
  if (!unlocked) {
    throw new Error("Fase bloqueada. Conclua a fase anterior primeiro.");
  }

  if (step.lessonNodes.length > 0) {
    console.log(
      `[SUBSTEPS][CACHE_HIT] stepId=${step.id} existingLessonNodes=${step.lessonNodes.length}`
    );
    return step.lessonNodes;
  }

  const provider = await getAIProvider(SUBSTEPS_AI);

  console.log(
    `[SUBSTEPS][INPUT_CONTEXT] stepId=${step.id} course="${step.phase.course.title}" phase="${step.phase.title}" step="${step.title}"`
  );

  const generated = await provider.generateStepSubsteps({
    courseTitle: step.phase.course.title,
    courseSummary: step.phase.course.summary,
    orderingMode: step.phase.course.orderingMode,
    scope: step.phase.course.scope,
    phaseTitle: step.phase.title,
    phaseDescription: step.phase.description,
    phaseObjective: step.phase.objective,
    stepTitle: step.title,
    stepDescription: step.description,
    stepObjective: step.objective
  });

  const nodes = normalizeSubsteps({
    phaseOrder: step.phase.order,
    stepOrder: step.order,
    fallbackDepth: step.phase.estimatedDepth,
    raw: generated
  });

  console.log(
    `[SUBSTEPS][OUTPUT_GENERATED] stepId=${step.id} generatedCount=${generated.length} normalizedCount=${nodes.length}`
  );

  await prisma.$transaction(
    nodes.map((node, index) =>
      prisma.lessonNode.upsert({
        where: {
          stepId_order: {
            stepId: step.id,
            order: index + 1
          }
        },
        create: {
          stepId: step.id,
          title: node.title,
          objective: node.objective,
          depth: node.depth,
          expectedConcepts: node.expectedConcepts,
          order: index + 1
        },
        update: {
          title: node.title,
          objective: node.objective,
          depth: node.depth,
          expectedConcepts: node.expectedConcepts
        }
      })
    )
  );

  const refreshed = await prisma.step.findUnique({
    where: { id: step.id },
    include: {
      lessonNodes: {
        orderBy: { order: "asc" },
        include: { content: true }
      }
    }
  });

  console.log(
    `[SUBSTEPS][PERSISTED] stepId=${step.id} persistedLessonNodes=${refreshed?.lessonNodes.length ?? 0}`
  );

  return refreshed?.lessonNodes ?? [];
}

export async function generateStepSubsteps(stepId: string) {
  const inFlight = inFlightSubstepsGeneration.get(stepId);
  if (inFlight) {
    console.log(`[SUBSTEPS][DEDUP_HIT] stepId=${stepId}`);
    return inFlight;
  }

  const task = generateStepSubstepsInternal(stepId).finally(() => {
    inFlightSubstepsGeneration.delete(stepId);
  });

  inFlightSubstepsGeneration.set(stepId, task);
  return task;
}
