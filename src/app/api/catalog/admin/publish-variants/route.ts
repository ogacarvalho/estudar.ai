import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

type PublishStatus = "partial" | "published";

function parsePublishStatus(value: unknown): PublishStatus {
  const parsed = String(value ?? "").trim();
  if (parsed === "partial" || parsed === "published") {
    return parsed;
  }
  throw validationError("targetStatus deve ser partial ou published.");
}

function parsePositiveInt(value: unknown, fallback: number, min = 1, max = 2000): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseVariantIds(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((item) => String(item ?? "").trim())
        .filter(Boolean)
    )
  );
}

export async function POST(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const targetStatus = parsePublishStatus(body.targetStatus);
    const variantIds = parseVariantIds(body.variantIds);
    const limit = parsePositiveInt(body.limit, 200, 1, 5000);

    const variants = await prisma.courseVariant.findMany({
      where: {
        status: "active",
        ...(variantIds.length ? { id: { in: variantIds } } : {}),
        currentVersionId: { not: null }
      },
      orderBy: { updatedAt: "asc" },
      take: limit,
      select: {
        id: true,
        currentVersionId: true
      }
    });

    const versionIds = variants
      .map((item) => item.currentVersionId)
      .filter((value): value is string => Boolean(value));

    if (!versionIds.length) {
      return Response.json({
        scannedVariants: variants.length,
        affectedVersions: 0,
        targetStatus,
        updated: 0
      });
    }

    const now = new Date();
    const updated = await prisma.courseVersion.updateMany({
      where: {
        id: { in: versionIds }
      },
      data: {
        status: targetStatus,
        publishedAt: now,
        generationStage: "cover"
      }
    });

    return Response.json({
      scannedVariants: variants.length,
      affectedVersions: versionIds.length,
      targetStatus,
      updated: updated.count,
      publishedAt: now.toISOString()
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
