import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";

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

function parseAdminToken(request: Request): void {
  const configured = process.env.CATALOG_ADMIN_TOKEN?.trim();
  if (!configured) {
    throw validationError("CATALOG_ADMIN_TOKEN nao configurado.");
  }
  const incoming = request.headers.get("x-admin-token")?.trim();
  if (!incoming || incoming !== configured) {
    throw validationError("Token administrativo invalido.");
  }
}

export async function POST(request: Request) {
  try {
    parseAdminToken(request);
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
        id: true
      }
    });

    let inserted = 0;
    let existing = 0;
    const errors: Array<{ variantId: string; error: string }> = [];

    for (const variant of variants) {
      try {
        await prisma.generationJob.create({
          data: {
            targetType: "course_variant",
            targetId: variant.id,
            stage: "outline",
            status: "pending",
            maxAttempts: 5,
            priority: 0,
            idempotencyKey: `outline:course_variant:${variant.id}`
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
      failed: errors.length,
      errors: errors.slice(0, 20)
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
