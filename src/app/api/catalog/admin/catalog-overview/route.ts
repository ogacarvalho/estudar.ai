import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";

type CountRow = {
  key: string;
  count: number;
};

type StageStatusRow = {
  stage: string;
  status: string;
  count: number;
};

export async function GET(request: Request) {
  try {
    assertCatalogAdminToken(request);

    const [
      familyTotal,
      variantTotal,
      versionTotal,
      lessonsTotal,
      variantStatusRows,
      variantLanguageRows,
      variantLevelRows,
      versionStatusRows,
      lessonStatusRows,
      jobRows
    ] = await Promise.all([
      prisma.courseFamily.count(),
      prisma.courseVariant.count(),
      prisma.courseVersion.count(),
      prisma.catalogLesson.count(),
      prisma.$queryRaw<CountRow[]>`
        SELECT "status"::text AS key, COUNT(*)::int AS count
        FROM "course_variant"
        GROUP BY "status"
      `,
      prisma.$queryRaw<CountRow[]>`
        SELECT "language"::text AS key, COUNT(*)::int AS count
        FROM "course_variant"
        GROUP BY "language"
      `,
      prisma.$queryRaw<CountRow[]>`
        SELECT "level"::text AS key, COUNT(*)::int AS count
        FROM "course_variant"
        GROUP BY "level"
      `,
      prisma.$queryRaw<CountRow[]>`
        SELECT "status"::text AS key, COUNT(*)::int AS count
        FROM "course_version"
        GROUP BY "status"
      `,
      prisma.$queryRaw<CountRow[]>`
        SELECT "status"::text AS key, COUNT(*)::int AS count
        FROM "lesson"
        GROUP BY "status"
      `,
      prisma.$queryRaw<StageStatusRow[]>`
        SELECT
          "stage"::text AS stage,
          "status"::text AS status,
          COUNT(*)::int AS count
        FROM "generation_job"
        GROUP BY "stage", "status"
        ORDER BY "stage", "status"
      `
    ]);

    const jobsByStage = jobRows.reduce<Record<string, Record<string, number>>>((acc, row) => {
      if (!acc[row.stage]) acc[row.stage] = {};
      acc[row.stage][row.status] = row.count;
      return acc;
    }, {});

    return Response.json({
      generatedAt: new Date().toISOString(),
      totals: {
        families: familyTotal,
        variants: variantTotal,
        versions: versionTotal,
        lessons: lessonsTotal
      },
      variants: {
        byStatus: variantStatusRows,
        byLanguage: variantLanguageRows,
        byLevel: variantLevelRows
      },
      versions: {
        byStatus: versionStatusRows
      },
      lessons: {
        byStatus: lessonStatusRows
      },
      jobs: {
        byStage: jobsByStage
      }
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
