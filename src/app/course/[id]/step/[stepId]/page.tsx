import Link from "next/link";
import { notFound } from "next/navigation";
import { StepViewer } from "@/components/step-viewer";
import { DEFAULT_AI_MODEL, DEFAULT_AI_PROVIDER } from "@/lib/ai/config";
import { prisma } from "@/lib/db/prisma";
import { getUnlockedPhaseOrder } from "@/modules/learning/domain/policies/progress.policy";
import type { LessonContent } from "@/lib/types/lesson";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; stepId: string }>;
};

const LEGACY_FRONT_USER_ID = process.env.LEGACY_FRONT_USER_ID || "legacy-front-user";

export default async function StepPage({ params }: Props) {
  const { id, stepId } = await params;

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
      currentVersion: {
        select: {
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
                    orderBy: { sortOrder: "asc" },
                    select: {
                      id: true,
                      title: true,
                      objective: true,
                      sortOrder: true,
                      depth: true,
                      expectedConcepts: true,
                      content: {
                        select: {
                          contentJson: true
                        }
                      },
                      assets: {
                        where: {
                          type: "image",
                          status: "succeeded"
                        },
                        orderBy: { updatedAt: "desc" },
                        take: 1,
                        include: {
                          unifiedAsset: {
                            select: {
                              publicUrl: true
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
      }
    }
  });

  if (!variant || !variant.currentVersion) {
    notFound();
  }

  const moduleOfLesson = variant.currentVersion.modules.find((module) =>
    module.lessons.some((lesson) => lesson.id === stepId)
  );
  const lesson = moduleOfLesson?.lessons.find((item) => item.id === stepId);

  if (!moduleOfLesson || !lesson) {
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

  const allLessonIds = variant.currentVersion.modules.flatMap((module) => module.lessons.map((item) => item.id));
  const progressRows =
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
    progressRows.filter((item) => item.status === "completed").map((item) => item.lessonId)
  );

  const phasesForUnlock = variant.currentVersion.modules.map((module) => ({
    order: module.sortOrder,
    steps: module.lessons.map((item) => ({ isCompleted: completedLessonIds.has(item.id) }))
  }));
  const unlockedOrder = getUnlockedPhaseOrder(phasesForUnlock);
  const isUnlocked = moduleOfLesson.sortOrder <= unlockedOrder;
  const isCompleted = completedLessonIds.has(lesson.id);

  return (
    <div className="space-y-6">
      <Link href={`/course/${id}`} className="text-sm text-muted hover:text-ink">
        ← Voltar para curso
      </Link>

      <StepViewer
        stepId={lesson.id}
        courseId={id}
        aiProvider={DEFAULT_AI_PROVIDER}
        aiModel={DEFAULT_AI_MODEL}
        title={lesson.title}
        description={`Modulo ${moduleOfLesson.sortOrder}: ${moduleOfLesson.title}`}
        lessonNodes={lesson.lessonNodes.map((node) => ({
          id: node.id,
          title: node.title,
          objective: node.objective,
          order: node.sortOrder,
          depth: node.depth,
          expectedConcepts: Array.isArray(node.expectedConcepts)
            ? node.expectedConcepts.map((item) => String(item))
            : [],
          content: (node.content?.contentJson as LessonContent | null) ?? null,
          imageAsset: node.assets[0]
            ? (() => {
                const resolvedUrl = node.assets[0].unifiedAsset?.publicUrl || node.assets[0].url;
                if (!resolvedUrl) return null;
                return {
                  id: node.assets[0].id,
                  kind: node.assets[0].kind,
                  url: resolvedUrl,
                  altText: node.assets[0].altText,
                  caption: node.assets[0].caption,
                  width: node.assets[0].width,
                  height: node.assets[0].height
                };
              })()
            : null
        }))}
        isCompleted={isCompleted}
        isUnlocked={isUnlocked}
      />
    </div>
  );
}
