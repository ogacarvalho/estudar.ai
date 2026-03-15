import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

function parseBoundedInt(value: string | null, fallback: number, min: number, max: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseStatus(value: string | null): "partial" | "published" {
  if (!value) return "partial";
  if (value === "partial" || value === "published") return value;
  throw validationError("status invalido. Use partial ou published.");
}

function parseLanguage(value: string | null): "pt" | "en" | "es" | undefined {
  if (!value) return undefined;
  if (value === "pt" || value === "en" || value === "es") return value;
  throw validationError("language invalido.");
}

function parseLevel(value: string | null): "basic" | "medium" | "advanced" | undefined {
  if (!value) return undefined;
  if (value === "basic" || value === "medium" || value === "advanced") return value;
  throw validationError("level invalido.");
}

function hashInt(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export async function GET(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const { searchParams } = new URL(request.url);

    const sampleSize = parseBoundedInt(searchParams.get("sampleSize"), 30, 5, 200);
    const status = parseStatus(searchParams.get("status"));
    const language = parseLanguage(searchParams.get("language"));
    const level = parseLevel(searchParams.get("level"));
    const seed = searchParams.get("seed") || new Date().toISOString().slice(0, 10);

    const variants = await prisma.courseVariant.findMany({
      where: {
        status: "active",
        ...(language ? { language } : {}),
        ...(level ? { level } : {}),
        currentVersion: {
          is: {
            status
          }
        }
      },
      select: {
        id: true,
        title: true,
        language: true,
        level: true,
        currentVersion: {
          select: {
            id: true,
            status: true,
            modules: {
              select: {
                id: true,
                title: true,
                lessons: {
                  where: { status: { not: "archived" } },
                  select: {
                    id: true,
                    title: true,
                    status: true,
                    content: {
                      select: { id: true, markdown: true, ttsStatus: true }
                    }
                  }
                }
              }
            }
          }
        }
      },
      take: 2000
    });

    const sorted = [...variants].sort((a, b) => {
      const ah = hashInt(`${seed}:${a.id}`);
      const bh = hashInt(`${seed}:${b.id}`);
      return ah - bh;
    });

    const sample = sorted.slice(0, sampleSize).map((variant) => {
      const lessons = variant.currentVersion?.modules.flatMap((module) => module.lessons) ?? [];
      const totalLessons = lessons.length;
      const lessonsWithContent = lessons.filter((lesson) => Boolean(lesson.content?.markdown?.trim())).length;
      const lessonsWithTts = lessons.filter((lesson) => lesson.content?.ttsStatus === "succeeded").length;
      const contentCoveragePercent = totalLessons === 0 ? 0 : Math.round((lessonsWithContent / totalLessons) * 100);
      const ttsCoveragePercent = totalLessons === 0 ? 0 : Math.round((lessonsWithTts / totalLessons) * 100);

      return {
        variantId: variant.id,
        title: variant.title,
        language: variant.language,
        level: variant.level,
        versionStatus: variant.currentVersion?.status ?? null,
        totalLessons,
        lessonsWithContent,
        lessonsWithTts,
        contentCoveragePercent,
        ttsCoveragePercent
      };
    });

    return Response.json({
      generatedAt: new Date().toISOString(),
      seed,
      filters: {
        status,
        language: language || null,
        level: level || null
      },
      totals: {
        candidates: variants.length,
        sampled: sample.length
      },
      sample
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
