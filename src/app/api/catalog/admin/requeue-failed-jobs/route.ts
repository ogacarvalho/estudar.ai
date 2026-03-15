import type { GenerationStage } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

const ALLOWED_STAGES: GenerationStage[] = ["outline", "substeps", "lesson_content", "tts", "cover"];

function parseOptionalStage(value: unknown): GenerationStage | undefined {
  const parsed = String(value ?? "").trim();
  if (!parsed) return undefined;
  if (!ALLOWED_STAGES.includes(parsed as GenerationStage)) {
    throw validationError("stage invalido.");
  }
  return parsed as GenerationStage;
}

function parseOptionalString(value: unknown): string | undefined {
  const parsed = String(value ?? "").trim();
  return parsed || undefined;
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parseBoundedInt(value: unknown, fallback: number, min: number, max: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export async function POST(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const stage = parseOptionalStage(body.stage);
    const targetType = parseOptionalString(body.targetType);
    const limit = parseBoundedInt(body.limit, 200, 1, 5000);
    const sinceHours = parseBoundedInt(body.sinceHours, 168, 1, 24 * 30);
    const includeCanceled = parseBoolean(body.includeCanceled, false);
    const resetAttempts = parseBoolean(body.resetAttempts, true);
    const onlyErrorLike = parseOptionalString(body.onlyErrorLike);

    const statuses: Array<"failed" | "canceled"> = includeCanceled ? ["failed", "canceled"] : ["failed"];
    const since = new Date(Date.now() - sinceHours * 60 * 60 * 1000);

    const jobs = await prisma.generationJob.findMany({
      where: {
        status: { in: statuses },
        ...(stage ? { stage } : {}),
        ...(targetType ? { targetType } : {}),
        ...(onlyErrorLike
          ? {
              OR: [
                { error: { contains: onlyErrorLike, mode: "insensitive" } },
                { lastError: { contains: onlyErrorLike, mode: "insensitive" } }
              ]
            }
          : {}),
        updatedAt: { gte: since }
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: {
        id: true,
        stage: true,
        targetType: true,
        status: true
      }
    });

    if (!jobs.length) {
      return Response.json({
        scanned: 0,
        requeued: 0,
        limit,
        sinceHours,
        includeCanceled,
        resetAttempts
      });
    }

    const ids = jobs.map((job) => job.id);
    const now = new Date();
    const updated = await prisma.generationJob.updateMany({
      where: { id: { in: ids } },
      data: {
        status: "pending",
        availableAt: now,
        lockedAt: null,
        lockedBy: null,
        startedAt: null,
        finishedAt: null,
        error: null,
        ...(resetAttempts ? { attempts: 0 } : {})
      }
    });

    const byStage = jobs.reduce<Record<string, number>>((acc, job) => {
      const key = `${job.stage}:${job.targetType}`;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return Response.json({
      scanned: jobs.length,
      requeued: updated.count,
      limit,
      sinceHours,
      includeCanceled,
      resetAttempts,
      filters: {
        stage: stage || null,
        targetType: targetType || null,
        onlyErrorLike: onlyErrorLike || null
      },
      byStageTarget: byStage,
      sampleIds: ids.slice(0, 30)
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
