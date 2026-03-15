import { NextResponse } from "next/server";
import { GetGenerationJobUseCase } from "@/modules/generation/application/use-cases/get-generation-job.use-case";
import { PrismaGenerationJobRepository } from "@/modules/generation/infrastructure/persistence/prisma-generation-job.repository";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

const repository = new PrismaGenerationJobRepository();
const useCase = new GetGenerationJobUseCase(repository);

export async function getGenerationJobController(jobId: string): Promise<NextResponse> {
  try {
    const output = await useCase.execute(jobId);
    const [pendingJobs, runningJobs, stuckRunningOver10m] = await Promise.all([
      prisma.generationJob.count({ where: { status: "pending" } }),
      prisma.generationJob.count({ where: { status: "running" } }),
      prisma.generationJob.count({
        where: {
          status: "running",
          lockedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) }
        }
      })
    ]);

    const diagnostics = {
      pendingJobs,
      runningJobs,
      stuckRunningOver10m,
      workerLikelyOffline:
        output.job.status === "pending" &&
        output.job.startedAt === null &&
        output.job.lockedAt === null &&
        output.job.attempts === 0
    };

    console.log(
      JSON.stringify({
        event: "generation.job.status",
        jobId,
        status: output.job.status,
        attempts: output.job.attempts,
        stage: output.job.stage,
        targetType: output.job.targetType,
        targetId: output.job.targetId,
        diagnostics
      })
    );

    return NextResponse.json({ ...output, diagnostics });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
