import { prisma } from "../src/shared/infra/prisma/client";

async function main(): Promise<void> {
  const userId = String(process.env.SMOKE_USER_ID || "phase5-smoke-user").trim();

  const variant = await prisma.courseVariant.findFirst({
    where: {
      status: "active",
      currentVersion: {
        is: {
          status: { in: ["partial", "published"] }
        }
      }
    },
    select: {
      id: true,
      currentVersionId: true
    },
    orderBy: { createdAt: "asc" }
  });

  if (!variant?.currentVersionId) {
    throw new Error("Nenhuma variante ativa com currentVersion parcial/publicada encontrada.");
  }

  const lessons = await prisma.catalogLesson.findMany({
    where: {
      module: {
        courseVersionId: variant.currentVersionId
      }
    },
    select: {
      id: true,
      sortOrder: true,
      module: {
        select: {
          sortOrder: true
        }
      }
    },
    orderBy: [{ module: { sortOrder: "asc" } }, { sortOrder: "asc" }]
  });

  if (!lessons.length) {
    throw new Error("A variante selecionada nao possui licoes para validar progresso.");
  }

  const firstLessonId = lessons[0].id;

  const enrollment = await prisma.userCourseEnrollment.upsert({
    where: {
      userId_courseVariantId: {
        userId,
        courseVariantId: variant.id
      }
    },
    create: {
      userId,
      courseVariantId: variant.id,
      progressPercent: 0,
      lastLessonId: null
    },
    update: {},
    select: {
      id: true
    }
  });

  await prisma.userLessonProgress.upsert({
    where: {
      enrollmentId_lessonId: {
        enrollmentId: enrollment.id,
        lessonId: firstLessonId
      }
    },
    create: {
      enrollmentId: enrollment.id,
      lessonId: firstLessonId,
      status: "completed",
      consumedSeconds: 120,
      completedAt: new Date()
    },
    update: {
      status: "completed",
      consumedSeconds: 120,
      completedAt: new Date()
    }
  });

  const completedCount = await prisma.userLessonProgress.count({
    where: {
      enrollmentId: enrollment.id,
      status: "completed"
    }
  });

  const progressPercent = Math.round((completedCount / lessons.length) * 100);
  await prisma.userCourseEnrollment.update({
    where: { id: enrollment.id },
    data: {
      progressPercent,
      lastLessonId: firstLessonId,
      completedAt: progressPercent >= 100 ? new Date() : null
    }
  });

  console.log(
    JSON.stringify(
      {
        userId,
        enrollmentId: enrollment.id,
        courseVariantId: variant.id,
        lessonsTotal: lessons.length,
        completedLessons: completedCount,
        progressPercent
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[smoke-catalog-progress] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
