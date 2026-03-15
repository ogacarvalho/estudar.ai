import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parsePositiveInt(value: unknown, fallback: number, min = 1, max = 500): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function POST(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const limit = parsePositiveInt(body.limit, 100, 1, 1000);
    const onlyWithoutCurrentVersion = parseBoolean(body.onlyWithoutCurrentVersion, true);
    const language = String(body.language ?? "").trim();
    const level = String(body.level ?? "").trim();

    const variants = await prisma.courseVariant.findMany({
      where: {
        status: "active",
        ...(onlyWithoutCurrentVersion ? { currentVersionId: null } : {}),
        ...(language === "pt" || language === "en" || language === "es" ? { language } : {}),
        ...(level === "basic" || level === "medium" || level === "advanced" ? { level } : {})
      },
      orderBy: { createdAt: "asc" },
      take: limit,
      select: {
        id: true,
        title: true,
        description: true,
        language: true,
        level: true,
        family: {
          select: {
            primaryCategoryId: true
          }
        }
      }
    });

    let inserted = 0;
    let existing = 0;
    let skippedInFlight = 0;
    let skippedDuplicatePrompt = 0;
    const errors: Array<{ variantId: string; error: string }> = [];

    for (const variant of variants) {
      const idempotencyKey = `outline:course_variant:${variant.id}`;
      const promptText = normalizeText(`${variant.title}. ${variant.description}`);
      const normalizedPrompt = promptText.toLowerCase();
      const promptHash = sha256(normalizedPrompt);
      const titleNormalized = normalizeText(variant.title).toLowerCase();
      const categoryId = variant.family.primaryCategoryId;

      const [inFlightOutlineJob, duplicateByPrompt] = await Promise.all([
        prisma.generationJob.findFirst({
          where: {
            idempotencyKey,
            status: { in: ["pending", "running"] }
          },
          select: { id: true }
        }),
        prisma.courseVersion.findFirst({
          where: {
            variantId: variant.id,
            status: { in: ["partial", "published"] },
            sourcePrompt: {
              is: {
                promptHash,
                titleNormalized,
                language: variant.language,
                level: variant.level,
                categoryId
              }
            }
          },
          select: { id: true }
        })
      ]);

      if (inFlightOutlineJob) {
        skippedInFlight += 1;
        continue;
      }

      if (duplicateByPrompt) {
        skippedDuplicatePrompt += 1;
        continue;
      }

      try {
        await prisma.generationJob.create({
          data: {
            targetType: "course_variant",
            targetId: variant.id,
            stage: "outline",
            status: "pending",
            maxAttempts: 5,
            priority: 0,
            idempotencyKey
          }
        });
        inserted += 1;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          existing += 1;
          continue;
        }
        errors.push({
          variantId: variant.id,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    return Response.json({
      scanned: variants.length,
      inserted,
      existing,
      skippedInFlight,
      skippedDuplicatePrompt,
      failed: errors.length,
      errors: errors.slice(0, 20)
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
