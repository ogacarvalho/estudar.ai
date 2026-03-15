import { prisma } from "../src/shared/infra/prisma/client";
import { Prisma } from "@prisma/client";
import type { GenerationJobStatus, GenerationStage } from "@prisma/client";
import { GenerateSubstepsUseCase } from "../src/modules/learning/application/use-cases/generate-substeps.use-case";
import { GenerateLessonContentUseCase } from "../src/modules/learning/application/use-cases/generate-lesson-content.use-case";
import { GenerateLessonAssetsUseCase } from "../src/modules/learning/application/use-cases/generate-lesson-assets.use-case";
import { PrismaLearningRepository } from "../src/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "../src/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { OpenAIImageProvider } from "../src/modules/learning/infrastructure/providers/openai-image.provider";
import { createAssetStorage } from "../src/modules/learning/infrastructure/storage/create-asset-storage";
import type { AISelection, AIProviderName } from "../src/lib/types/course";

type GenerationJobRow = {
  id: string;
  targetType: string;
  targetId: string;
  stage: GenerationStage;
  provider: string | null;
  model: string | null;
  attempts: number;
  maxAttempts: number;
};

const POLL_INTERVAL_MS = Number(process.env.GENERATION_WORKER_POLL_MS || "1500");
const LOCK_TIMEOUT_MS = Number(process.env.GENERATION_WORKER_LOCK_TIMEOUT_MS || "600000");
const WORKER_ID = process.env.WORKER_ID || `worker-${process.pid}`;

function withBackoff(attempts: number): Date {
  const base = 2 ** Math.max(0, attempts - 1);
  const delayMs = Math.min(300000, base * 1000);
  return new Date(Date.now() + delayMs);
}

async function requeueStuckJobs(): Promise<number> {
  const cutoff = new Date(Date.now() - LOCK_TIMEOUT_MS);
  const requeued = await prisma.generationJob.updateMany({
    where: {
      status: "running",
      lockedAt: { lt: cutoff }
    },
    data: {
      status: "pending",
      lockedAt: null,
      lockedBy: null,
      availableAt: new Date()
    }
  });

  return requeued.count;
}

async function claimNextJob(): Promise<GenerationJobRow | null> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe<GenerationJobRow[]>(
      `
      SELECT "id", "targetType", "targetId", "stage", "provider", "model", "attempts", "maxAttempts"
      FROM generation_job
      WHERE "status" = 'pending'::"GenerationJobStatus" AND "availableAt" <= now()
      ORDER BY "priority" DESC, "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
      `
    );

    const row = rows[0];
    if (!row) return null;

    await tx.generationJob.update({
      where: { id: row.id },
      data: {
        status: "running",
        startedAt: new Date(),
        lockedAt: new Date(),
        lockedBy: WORKER_ID,
        attempts: { increment: 1 }
      }
    });

    return row;
  });
}

async function enqueueCoverJob(input: { lessonNodeId: string }): Promise<void> {
  const idempotencyKey = `cover:lesson_node:${input.lessonNodeId}`;

  try {
    await prisma.generationJob.create({
      data: {
        targetType: "lesson_node",
        targetId: input.lessonNodeId,
        stage: "cover",
        status: "pending",
        maxAttempts: 5,
        priority: 0,
        idempotencyKey
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Job ja existe e permanece idempotente.
      return;
    }
    throw error;
  }
}

function parseAISelection(input: { provider: string | null; model: string | null }): AISelection | undefined {
  const provider =
    input.provider === "openai" || input.provider === "ollama"
      ? (input.provider as AIProviderName)
      : undefined;
  const model = input.model?.trim() || undefined;

  if (!provider && !model) return undefined;
  return { provider, model };
}

async function processByStage(job: Pick<GenerationJobRow, "stage" | "targetType" | "targetId" | "provider" | "model">): Promise<void> {
  switch (job.stage) {
    case "substeps": {
      if (job.targetType !== "step") {
        throw new Error(`Stage substeps requer targetType=step. Recebido: ${job.targetType}`);
      }
      const repository = new PrismaLearningRepository();
      const useCase = new GenerateSubstepsUseCase(repository);
      await useCase.execute(job.targetId);
      return;
    }
    case "lesson_content": {
      if (job.targetType !== "lesson_node") {
        throw new Error(`Stage lesson_content requer targetType=lesson_node. Recebido: ${job.targetType}`);
      }
      const repository = new PrismaLearningRepository();
      const assetRepository = new PrismaLessonAssetRepository();
      const useCase = new GenerateLessonContentUseCase(repository, assetRepository);
      const output = await useCase.execute({
        nodeId: job.targetId,
        selection: parseAISelection({ provider: job.provider, model: job.model })
      });
      if (output.imagePlan.shouldGenerate) {
        await enqueueCoverJob({ lessonNodeId: job.targetId });
      }
      return;
    }
    case "cover": {
      if (job.targetType !== "lesson_node") {
        throw new Error(`Stage cover requer targetType=lesson_node. Recebido: ${job.targetType}`);
      }
      const repository = new PrismaLessonAssetRepository();
      const provider = new OpenAIImageProvider();
      const storage = createAssetStorage();
      const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);
      await useCase.execute({ lessonNodeId: job.targetId });
      return;
    }
    case "outline":
    case "tts":
      throw new Error(`Stage ainda nao implementado no worker: ${job.stage}`);
    default:
      throw new Error(`Stage nao suportado: ${String(job.stage)}`);
  }
}

async function finishJob(input: {
  id: string;
  status: GenerationJobStatus;
  error?: string;
  nextAvailableAt?: Date;
}): Promise<void> {
  await prisma.generationJob.update({
    where: { id: input.id },
    data: {
      status: input.status,
      error: input.status === "failed" ? input.error?.slice(0, 2000) : null,
      lastError: input.error?.slice(0, 2000) ?? null,
      finishedAt: input.status === "succeeded" || input.status === "failed" ? new Date() : null,
      availableAt: input.nextAvailableAt,
      lockedAt: null,
      lockedBy: null
    }
  });
}

async function processJob(job: GenerationJobRow): Promise<void> {
  const nextAttempts = job.attempts + 1;

  try {
    await processByStage(job);
    await finishJob({ id: job.id, status: "succeeded" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido no worker.";
    if (nextAttempts >= job.maxAttempts) {
      await finishJob({ id: job.id, status: "failed", error: message });
      return;
    }

    await finishJob({
      id: job.id,
      status: "pending",
      error: message,
      nextAvailableAt: withBackoff(nextAttempts)
    });
  }
}

async function run(): Promise<void> {
  console.log(`[generation-worker] iniciado id=${WORKER_ID}`);

  setInterval(() => {
    void requeueStuckJobs()
      .then((count) => {
        if (count > 0) {
          console.warn(`[generation-worker] jobs reencaminhados por timeout: ${count}`);
        }
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[generation-worker] erro no watchdog: ${message}`);
      });
  }, Math.max(POLL_INTERVAL_MS, 10000));

  for (;;) {
    const job = await claimNextJob();

    if (!job) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      continue;
    }

    await processJob(job);
  }
}

run().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[generation-worker] encerrado com erro: ${message}`);
  process.exit(1);
});
