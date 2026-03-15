import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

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

type CoverageRow = {
  variant_id: string;
  variant_title: string;
  version_id: string;
  total_lessons: number;
  lessons_with_content: number;
};

export async function POST(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const minCoveragePercent = parseBoundedInt(body.minCoveragePercent, 60, 1, 100);
    const limit = parseBoundedInt(body.limit, 200, 1, 2000);
    const dryRun = parseBoolean(body.dryRun, true);
    const language = String(body.language ?? "").trim();
    const level = String(body.level ?? "").trim();

    if (language && !["pt", "en", "es"].includes(language)) {
      throw validationError("language invalido.");
    }
    if (level && !["basic", "medium", "advanced"].includes(level)) {
      throw validationError("level invalido.");
    }

    const rows = await prisma.$queryRaw<CoverageRow[]>`
      WITH lesson_stats AS (
        SELECT
          cv."id" AS version_id,
          cv."variantId" AS variant_id,
          COUNT(l."id")::int AS total_lessons,
          COUNT(CASE WHEN lc."id" IS NOT NULL AND LENGTH(TRIM(lc."markdown")) > 0 THEN 1 END)::int AS lessons_with_content
        FROM "course_version" cv
        JOIN "course_variant" v ON v."id" = cv."variantId"
        LEFT JOIN "module" m ON m."courseVersionId" = cv."id"
        LEFT JOIN "lesson" l ON l."moduleId" = m."id" AND l."status" <> 'archived'::"CatalogStatus"
        LEFT JOIN "lesson_content" lc ON lc."lessonId" = l."id"
        WHERE
          cv."status" = 'partial'::"CourseVersionStatus"
          AND v."status" = 'active'::"CatalogStatus"
          AND (${language || null}::text IS NULL OR v."language"::text = ${language || null}::text)
          AND (${level || null}::text IS NULL OR v."level"::text = ${level || null}::text)
        GROUP BY cv."id", cv."variantId"
      )
      SELECT
        ls.variant_id,
        v."title" AS variant_title,
        ls.version_id,
        ls.total_lessons,
        ls.lessons_with_content
      FROM lesson_stats ls
      JOIN "course_variant" v ON v."id" = ls.variant_id
      WHERE
        ls.total_lessons > 0
        AND (ls.lessons_with_content * 100 / ls.total_lessons) >= ${minCoveragePercent}
      ORDER BY (ls.lessons_with_content * 1.0 / ls.total_lessons) DESC, v."updatedAt" ASC
      LIMIT ${limit}
    `;

    const candidates = rows.map((row) => {
      const coveragePercent = row.total_lessons === 0 ? 0 : Math.round((row.lessons_with_content / row.total_lessons) * 100);
      return {
        variantId: row.variant_id,
        variantTitle: row.variant_title,
        versionId: row.version_id,
        totalLessons: row.total_lessons,
        lessonsWithContent: row.lessons_with_content,
        coveragePercent
      };
    });

    if (dryRun || !candidates.length) {
      return Response.json({
        dryRun: true,
        minCoveragePercent,
        scannedCandidates: candidates.length,
        candidates: candidates.slice(0, 200)
      });
    }

    const versionIds = candidates.map((candidate) => candidate.versionId);
    const now = new Date();
    const updated = await prisma.courseVersion.updateMany({
      where: {
        id: { in: versionIds }
      },
      data: {
        status: "published",
        publishedAt: now
      }
    });

    return Response.json({
      dryRun: false,
      minCoveragePercent,
      promoted: updated.count,
      promotedAt: now.toISOString(),
      sample: candidates.slice(0, 100)
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
