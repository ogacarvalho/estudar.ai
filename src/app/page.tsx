import { CourseLibrary } from "@/components/course-library";
import { CourseSidebar } from "@/components/course-sidebar";
import { NewCourseInput } from "@/components/new-course-input";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

const LEGACY_FRONT_USER_ID = process.env.LEGACY_FRONT_USER_ID || "legacy-front-user";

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
    take: 30,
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
                select: { id: true }
              }
            }
          }
        }
      },
      enrollments: {
        where: { userId: LEGACY_FRONT_USER_ID },
        select: {
          lessonProgress: {
            where: {
              status: "completed",
              lesson: { status: { not: "archived" } }
            },
            select: { lessonId: true }
          }
        },
        take: 1
      }
    }
  });

  const coursesWithProgress = variants.map((variant) => {
    const totalSteps = variant.currentVersion?.modules.reduce((sum, module) => sum + module.lessons.length, 0) ?? 0;
    const completedSteps = variant.enrollments[0]?.lessonProgress.length ?? 0;
    const progressPercent = totalSteps === 0 ? 0 : Math.round((completedSteps / totalSteps) * 100);

    return {
      id: variant.id,
      title: variant.currentVersion?.generatedTitle || variant.title,
      summary: variant.currentVersion?.generatedSummary || variant.description,
      orderingMode: "foundational" as const,
      scope: "medium" as const,
      createdAt: variant.createdAt.toISOString(),
      progress: {
        completedSteps,
        totalSteps,
        percent: progressPercent
      }
    };
  });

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
        <NewCourseInput />
      </section>
    </div>
  );
}
