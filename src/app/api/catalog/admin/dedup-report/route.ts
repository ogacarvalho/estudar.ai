import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

function parseMaxGroups(searchParams: URLSearchParams): number {
  const value = searchParams.get("maxGroups");
  if (!value) return 30;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
    throw validationError("maxGroups deve estar entre 1 e 200.");
  }
  return parsed;
}

type PromptDuplicateRow = {
  prompt_hash: string;
  language: string;
  level: string;
  category_id: string | null;
  title_normalized: string | null;
  qty: number;
  first_seen: Date;
  last_seen: Date;
};

type OutlineDuplicateRow = {
  outline_hash: string;
  qty: number;
  variants: number;
  first_seen: Date;
  last_seen: Date;
};

export async function GET(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const { searchParams } = new URL(request.url);
    const maxGroups = parseMaxGroups(searchParams);

    const [promptGroups, outlineGroups, totals] = await Promise.all([
      prisma.$queryRaw<PromptDuplicateRow[]>`
        SELECT
          gp."promptHash" AS prompt_hash,
          gp."language"::text AS language,
          gp."level"::text AS level,
          gp."categoryId" AS category_id,
          gp."titleNormalized" AS title_normalized,
          COUNT(*)::int AS qty,
          MIN(gp."createdAt") AS first_seen,
          MAX(gp."createdAt") AS last_seen
        FROM "generation_prompt" gp
        GROUP BY
          gp."promptHash",
          gp."language",
          gp."level",
          gp."categoryId",
          gp."titleNormalized"
        HAVING COUNT(*) > 1
        ORDER BY qty DESC, last_seen DESC
        LIMIT ${maxGroups}
      `,
      prisma.$queryRaw<OutlineDuplicateRow[]>`
        SELECT
          cv."outlineHash" AS outline_hash,
          COUNT(*)::int AS qty,
          COUNT(DISTINCT cv."variantId")::int AS variants,
          MIN(cv."createdAt") AS first_seen,
          MAX(cv."createdAt") AS last_seen
        FROM "course_version" cv
        WHERE cv."outlineHash" IS NOT NULL
        GROUP BY cv."outlineHash"
        HAVING COUNT(*) > 1
        ORDER BY qty DESC, last_seen DESC
        LIMIT ${maxGroups}
      `,
      Promise.all([
        prisma.generationPrompt.count(),
        prisma.courseVersion.count({
          where: { outlineHash: { not: null } }
        })
      ])
    ]);

    const totalPromptDuplicates = promptGroups.reduce((sum, item) => sum + item.qty, 0);
    const totalOutlineDuplicates = outlineGroups.reduce((sum, item) => sum + item.qty, 0);

    return Response.json({
      generatedAt: new Date().toISOString(),
      limits: { maxGroups },
      totals: {
        generationPrompts: totals[0],
        courseVersionsWithOutline: totals[1],
        promptDuplicateRows: totalPromptDuplicates,
        outlineDuplicateRows: totalOutlineDuplicates
      },
      groups: {
        promptHash: promptGroups.map((row) => ({
          promptHash: row.prompt_hash,
          language: row.language,
          level: row.level,
          categoryId: row.category_id,
          titleNormalized: row.title_normalized,
          count: row.qty,
          firstSeen: row.first_seen.toISOString(),
          lastSeen: row.last_seen.toISOString()
        })),
        outlineHash: outlineGroups.map((row) => ({
          outlineHash: row.outline_hash,
          count: row.qty,
          variants: row.variants,
          firstSeen: row.first_seen.toISOString(),
          lastSeen: row.last_seen.toISOString()
        }))
      }
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
