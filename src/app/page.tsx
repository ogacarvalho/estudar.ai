import { CourseLibrary } from "@/components/course-library";
import { CourseSidebar } from "@/components/course-sidebar";
import { NewCourseInput } from "@/components/new-course-input";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

const LEGACY_FRONT_USER_ID = process.env.LEGACY_FRONT_USER_ID || "legacy-front-user";
const COURSE_LIBRARY_FETCH_LIMIT = 500;

export default async function HomePage() {
  const variants = await prisma.courseVariant.findMany({
    where: {
      status: "active",
      currentVersion: {
        is: {
          status: { in: ["partial", "published"] }
        }
      }
    },
    orderBy: { createdAt: "desc" },
    take: COURSE_LIBRARY_FETCH_LIMIT,
    select: {
      id: true,
      title: true,
      description: true,
      createdAt: true,
      currentVersion: {
        select: {
          generatedTitle: true,
          generatedSummary: true,
          modules: {
            select: {
              lessons: {
                where: { status: { not: "archived" } },
                select: {
                  id: true,
                  lessonNodes: {
                    select: {
                      content: {
                        select: { id: true }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      enrollments: {
        where: { userId: LEGACY_FRONT_USER_ID },
        orderBy: { updatedAt: "desc" },
        select: {
          updatedAt: true,
          lessonProgress: {
            where: { lesson: { status: { not: "archived" } } },
            select: {
              lessonId: true,
              status: true
            }
          }
        },
        take: 1
      }
    }
  });

  const coursesWithProgress = variants
    .map((variant) => {
    const lessons = variant.currentVersion?.modules.flatMap((module) => module.lessons) ?? [];
    const totalSteps = lessons.length;
    const lastViewedAt = variant.enrollments[0]?.updatedAt?.toISOString() || variant.createdAt.toISOString();
    const completedLessonIds = new Set(
      (variant.enrollments[0]?.lessonProgress ?? [])
        .filter((item) => item.status === "completed")
        .map((item) => item.lessonId)
    );
    const completedSteps = completedLessonIds.size;
    const progressValue = lessons.reduce((sum, lesson) => {
      if (completedLessonIds.has(lesson.id)) return sum + 1;
      const nodes = lesson.lessonNodes ?? [];
      if (!nodes.length) return sum;
      const generatedNodes = nodes.filter((node) => Boolean(node.content?.id)).length;
      return sum + generatedNodes / nodes.length;
    }, 0);
    const progressPercent = totalSteps === 0 ? 0 : Math.round((progressValue / totalSteps) * 100);

    return {
      id: variant.id,
      title: variant.currentVersion?.generatedTitle || variant.title,
      summary: variant.currentVersion?.generatedSummary || variant.description,
      orderingMode: "foundational" as const,
      scope: "medium" as const,
      createdAt: variant.createdAt.toISOString(),
      lastViewedAt,
      progress: {
        completedSteps,
        totalSteps,
        percent: progressPercent
      }
    };
    })
    .sort((a, b) => Date.parse(b.lastViewedAt) - Date.parse(a.lastViewedAt))
    .map(({ lastViewedAt: _lastViewedAt, ...course }) => course);
  const latestCatalogCourses = variants.slice(0, 20).map((variant) => ({
    id: variant.id,
    title: variant.currentVersion?.generatedTitle || variant.title,
    summary: variant.currentVersion?.generatedSummary || variant.description
  }));

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 lg:min-h-[calc(100vh-4rem)]">
      <div className="lg:hidden">
        <details className="rounded-2xl border border-zinc-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_16px_38px_rgba(15,23,42,0.10)]">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold">Meus cursos</summary>
          <div className="border-t border-zinc-100 p-4">
            <CourseLibrary courses={coursesWithProgress} />
          </div>
        </details>
      </div>

      <CourseSidebar courses={coursesWithProgress} />

      <section className="mx-auto w-full max-w-3xl lg:flex lg:min-h-[calc(100vh-4rem)] lg:flex-col lg:justify-center">
        <NewCourseInput catalogCourses={latestCatalogCourses} />
      </section>
    </div>
  );
}
