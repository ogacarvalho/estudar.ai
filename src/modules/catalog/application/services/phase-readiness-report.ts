import { prisma } from "@/shared/infra/prisma/client";
import { isLegacyCourseCreationEnabled } from "@/modules/courses/presentation/http/utils/legacy-course-creation";

type JobAgg = {
  stage: string;
  status: string;
  count: number;
};

function parseIsoDateEnv(name: string): Date | null {
  const raw = String(process.env[name] || "").trim();
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export type PhaseReadinessReport = {
  generatedAt: string;
  flags: {
    CATALOG_MODE_ENABLED: boolean;
    ASYNC_GENERATION_ENABLED: boolean;
    LEGACY_COURSE_CREATION_ENABLED: boolean;
  };
  checks: {
    phase3Assets: {
      totalSucceededAssets: number;
      linkedAssets: number;
      missingUnified: number;
      missingPublicUrl: number;
      ready: boolean;
    };
    phase4CatalogScale: {
      families: number;
      activeVariants: number;
      partialOrPublishedVariants: number;
      ready: boolean;
    };
    phase5UserProgress: {
      enrollments: number;
      userLessonProgress: number;
      ready: boolean;
    };
    phase7Dedup: {
      promptHashDuplicateGroups: number;
      outlineHashDuplicateGroups: number;
      ready: boolean;
    };
    phase8LegacyDecommission: {
      legacyCoursesTotal: number;
      legacyCoursesLast30d: number;
      legacyCoursesLast7d: number;
      legacyCoursesSinceDisableAt: number | null;
      legacyDisableObservedAt: string | null;
      runningJobsStuckOver30m: number;
      ready: boolean;
    };
  };
  jobsByStageStatus: JobAgg[];
  nextActions: string[];
};

export async function buildPhaseReadinessReport(now = new Date()): Promise<PhaseReadinessReport> {
  const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const legacyDisableObservedAt = parseIsoDateEnv("LEGACY_COURSE_DISABLE_OBSERVED_AT");

  const [
    totalSucceededAssets,
    linkedAssets,
    missingPublicUrl,
    families,
    activeVariants,
    partialOrPublishedVariants,
    enrollments,
    userLessonProgress,
    promptHashDuplicateGroups,
    outlineHashDuplicateGroups,
    legacyCoursesTotal,
    legacyCoursesLast30d,
    legacyCoursesLast7d,
    legacyCoursesSinceDisableAt,
    runningJobsStuck,
    jobsAgg
  ] = await Promise.all([
    prisma.lessonAsset.count({ where: { status: "succeeded" } }),
    prisma.lessonAsset.count({ where: { status: "succeeded", unifiedAssetId: { not: null } } }),
    prisma.asset.count({ where: { status: "succeeded", publicUrl: null } }),
    prisma.courseFamily.count(),
    prisma.courseVariant.count({ where: { status: "active" } }),
    prisma.courseVariant.count({
      where: {
        status: "active",
        currentVersion: { is: { status: { in: ["partial", "published"] } } }
      }
    }),
    prisma.userCourseEnrollment.count(),
    prisma.userLessonProgress.count(),
    prisma.generationPrompt.groupBy({
      by: ["promptHash"],
      where: { promptHash: { not: "" } },
      _count: { _all: true },
      having: {
        promptHash: { _count: { gt: 1 } }
      }
    }),
    prisma.courseVersion.groupBy({
      by: ["outlineHash"],
      where: { outlineHash: { not: null } },
      _count: { _all: true },
      having: {
        outlineHash: { _count: { gt: 1 } }
      }
    }),
    prisma.course.count(),
    prisma.course.count({ where: { createdAt: { gte: last30d } } }),
    prisma.course.count({ where: { createdAt: { gte: last7d } } }),
    legacyDisableObservedAt
      ? prisma.course.count({ where: { createdAt: { gte: legacyDisableObservedAt } } })
      : Promise.resolve(0),
    prisma.generationJob.count({
      where: {
        status: "running",
        lockedAt: { lt: new Date(now.getTime() - 30 * 60 * 1000) }
      }
    }),
    prisma.$queryRaw<JobAgg[]>`
      SELECT stage::text as stage, status::text as status, count(*)::int as count
      FROM generation_job
      GROUP BY stage, status
      ORDER BY stage, status
    `
  ]);

  const phase3Ready = totalSucceededAssets === linkedAssets && missingPublicUrl === 0;
  const phase4Ready = families > 0 && activeVariants > 0 && partialOrPublishedVariants > 0;
  const phase5Ready = enrollments > 0 && userLessonProgress > 0;
  const phase7Ready = true;
  const phase8Ready =
    !isLegacyCourseCreationEnabled() &&
    (legacyDisableObservedAt ? legacyCoursesSinceDisableAt === 0 : legacyCoursesLast30d === 0);

  return {
    generatedAt: now.toISOString(),
    flags: {
      CATALOG_MODE_ENABLED: process.env.CATALOG_MODE_ENABLED === "1",
      ASYNC_GENERATION_ENABLED: process.env.ASYNC_GENERATION_ENABLED === "1",
      LEGACY_COURSE_CREATION_ENABLED: isLegacyCourseCreationEnabled()
    },
    checks: {
      phase3Assets: {
        totalSucceededAssets,
        linkedAssets,
        missingUnified: totalSucceededAssets - linkedAssets,
        missingPublicUrl,
        ready: phase3Ready
      },
      phase4CatalogScale: {
        families,
        activeVariants,
        partialOrPublishedVariants,
        ready: phase4Ready
      },
      phase5UserProgress: {
        enrollments,
        userLessonProgress,
        ready: phase5Ready
      },
      phase7Dedup: {
        promptHashDuplicateGroups: promptHashDuplicateGroups.length,
        outlineHashDuplicateGroups: outlineHashDuplicateGroups.length,
        ready: phase7Ready
      },
      phase8LegacyDecommission: {
        legacyCoursesTotal,
        legacyCoursesLast30d,
        legacyCoursesLast7d,
        legacyCoursesSinceDisableAt: legacyDisableObservedAt ? legacyCoursesSinceDisableAt : null,
        legacyDisableObservedAt: legacyDisableObservedAt ? legacyDisableObservedAt.toISOString() : null,
        runningJobsStuckOver30m: runningJobsStuck,
        ready: phase8Ready
      }
    },
    jobsByStageStatus: jobsAgg,
    nextActions: [
      !phase3Ready ? "Executar auditoria/migracao de assets para fechar Fase 3." : null,
      !phase4Ready ? "Ampliar seed/batch/publish para escalar catalogo publicado." : null,
      !phase5Ready ? "Estimular fluxo de matricula/progresso para validar Fase 5 em producao." : null,
      !phase8Ready
        ? "Desativar legado em producao e zerar criacoes em /api/courses por janela de observacao."
        : "Fase 8 pronta para consolidacao final (limpeza de codigo/tabelas legadas)."
    ].filter((item): item is string => Boolean(item))
  };
}
