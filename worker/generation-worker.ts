import { prisma } from "../src/shared/infra/prisma/client";
import type { GenerationJobStatus, GenerationStage } from "@prisma/client";

type GenerationJobRow = {
  id: string;
  stage: GenerationStage;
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
      SELECT "id", "stage", "attempts", "maxAttempts"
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

async function processByStage(stage: GenerationStage): Promise<void> {
  switch (stage) {
    case "outline":
    case "substeps":
    case "lesson_content":
    case "tts":
    case "cover":
      // TODO: conectar use-cases reais por stage.
      return;
    default:
      throw new Error(`Stage nao suportado: ${String(stage)}`);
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
    await processByStage(job.stage);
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
