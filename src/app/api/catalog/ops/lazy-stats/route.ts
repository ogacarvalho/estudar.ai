import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";

const LESSON_CONTENT_STAGE = "lesson_content";
const LESSON_TARGET_TYPE = "lesson";

function parseWindowHours(searchParams: URLSearchParams): number {
  const value = searchParams.get("hours");
  if (!value) return 24;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 168) {
    throw validationError("hours deve estar entre 1 e 168.");
  }
  return parsed;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const windowHours = parseWindowHours(searchParams);
    const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);

    const baseWhere = {
      stage: LESSON_CONTENT_STAGE,
      targetType: LESSON_TARGET_TYPE
    } as const;

    const [totalWindow, succeededWindow, failedWindow, retriedWindow, pendingNow, runningNow, failedSamples] =
      await Promise.all([
        prisma.generationJob.count({
          where: {
            ...baseWhere,
            createdAt: { gte: since }
          }
        }),
        prisma.generationJob.count({
          where: {
            ...baseWhere,
            status: "succeeded",
            createdAt: { gte: since }
          }
        }),
        prisma.generationJob.count({
          where: {
            ...baseWhere,
            status: "failed",
            createdAt: { gte: since }
          }
        }),
        prisma.generationJob.count({
          where: {
            ...baseWhere,
            createdAt: { gte: since },
            attempts: { gt: 1 }
          }
        }),
        prisma.generationJob.count({
          where: {
            ...baseWhere,
            status: "pending"
          }
        }),
        prisma.generationJob.count({
          where: {
            ...baseWhere,
            status: "running"
          }
        }),
        prisma.generationJob.findMany({
          where: {
            ...baseWhere,
            status: "failed",
            createdAt: { gte: since }
          },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: {
            id: true,
            targetId: true,
            attempts: true,
            lastError: true,
            updatedAt: true
          }
        })
      ]);

    const durationRows = await prisma.$queryRaw<Array<{ avg_ms: number | null }>>`
      SELECT AVG(EXTRACT(EPOCH FROM ("finishedAt" - "startedAt")) * 1000) AS avg_ms
      FROM "generation_job"
      WHERE "stage" = ${LESSON_CONTENT_STAGE}::"GenerationStage"
        AND "targetType" = ${LESSON_TARGET_TYPE}
        AND "status" = 'succeeded'::"GenerationJobStatus"
        AND "createdAt" >= ${since}
        AND "startedAt" IS NOT NULL
        AND "finishedAt" IS NOT NULL
    `;

    const avgDurationMs = Math.round(durationRows[0]?.avg_ms ?? 0);
    const successRatePercent = totalWindow === 0 ? 0 : Math.round((succeededWindow / totalWindow) * 100);
    const failureRatePercent = totalWindow === 0 ? 0 : Math.round((failedWindow / totalWindow) * 100);
    const retryRatePercent = totalWindow === 0 ? 0 : Math.round((retriedWindow / totalWindow) * 100);

    return Response.json({
      windowHours,
      since: since.toISOString(),
      totals: {
        created: totalWindow,
        succeeded: succeededWindow,
        failed: failedWindow,
        retried: retriedWindow
      },
      rates: {
        successRatePercent,
        failureRatePercent,
        retryRatePercent
      },
      queue: {
        pending: pendingNow,
        running: runningNow,
        inFlight: pendingNow + runningNow
      },
      latency: {
        avgDurationMs
      },
      recentFailures: failedSamples.map((item) => ({
        jobId: item.id,
        lessonId: item.targetId,
        attempts: item.attempts,
        lastError: item.lastError,
        updatedAt: item.updatedAt.toISOString()
      }))
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
