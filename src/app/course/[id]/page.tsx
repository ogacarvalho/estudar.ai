import { notFound } from "next/navigation";
import { CoursePageShell } from "@/components/course-page-shell";
import { prisma } from "@/lib/db/prisma";
import { calculateProgress, getUnlockedPhaseOrder } from "@/modules/learning/domain/policies/progress.policy";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

const LEGACY_FRONT_USER_ID = process.env.LEGACY_FRONT_USER_ID || "legacy-front-user";

export default async function CoursePage({ params }: Props) {
  const { id } = await params;

  const variant = await prisma.courseVariant.findFirst({
    where: {
      id,
      status: "active",
      currentVersion: {
        is: {
          status: { in: ["partial", "published"] }
        }
      }
    },
    select: {
      id: true,
      title: true,
      description: true,
      currentVersion: {
        select: {
          generatedTitle: true,
          generatedSummary: true,
          modules: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              sortOrder: true,
              lessons: {
                where: { status: { not: "archived" } },
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  title: true,
                  sortOrder: true,
                  lessonNodes: {
                    select: {
                      id: true,
                      content: {
                        select: {
                          id: true
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  if (!variant || !variant.currentVersion) {
    notFound();
  }

  const enrollment = await prisma.userCourseEnrollment.upsert({
    where: {
      userId_courseVariantId: {
        userId: LEGACY_FRONT_USER_ID,
        courseVariantId: variant.id
      }
    },
    create: {
      userId: LEGACY_FRONT_USER_ID,
      courseVariantId: variant.id
    },
    update: {
      updatedAt: new Date()
    },
    select: { id: true }
  });

  const allLessonIds = variant.currentVersion.modules.flatMap((module) => module.lessons.map((lesson) => lesson.id));
  const lessonProgressRows =
    allLessonIds.length > 0
      ? await prisma.userLessonProgress.findMany({
          where: {
            enrollmentId: enrollment.id,
            lessonId: { in: allLessonIds }
          },
          select: {
            lessonId: true,
            status: true
          }
        })
      : [];

  const completedLessonIds = new Set(
    lessonProgressRows.filter((item) => item.status === "completed").map((item) => item.lessonId)
  );

  const phases = variant.currentVersion.modules.map((module) => ({
    id: module.id,
    title: module.title,
    description: `Explore as licoes do modulo ${module.sortOrder}.`,
    objective: module.title,
    order: module.sortOrder,
    steps: module.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      order: lesson.sortOrder,
      isCompleted: completedLessonIds.has(lesson.id),
      lessonNodes: lesson.lessonNodes.map((node) => ({
        id: node.id,
        content: node.content
          ? {
              id: node.content.id,
              contentJson: { generated: true }
            }
          : null
      }))
    }))
  }));

  const unlockedOrder = getUnlockedPhaseOrder(phases);
  const progress = calculateProgress(phases);
  const displayTitle = variant.currentVersion.generatedTitle || variant.title;
  const displaySummary = variant.currentVersion.generatedSummary || variant.description;

  return (
    <CoursePageShell
      courseId={variant.id}
      courseTitle={displayTitle}
      courseSummary={displaySummary}
      progress={progress}
      phases={phases.map((phase) => ({
        ...phase,
        isUnlocked: phase.order <= unlockedOrder
      }))}
    />
  );
}
