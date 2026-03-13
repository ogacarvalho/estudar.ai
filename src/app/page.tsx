import { CourseLibrary } from "@/components/course-library";
import { CourseSidebar } from "@/components/course-sidebar";
import { NewCourseInput } from "@/components/new-course-input";
import { prisma } from "@/lib/db/prisma";
import { calculateProgress } from "@/modules/learning/domain/policies/progress.policy";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      phases: {
        include: {
          steps: {
            select: {
              isCompleted: true,
              lessonNodes: {
                select: {
                  content: {
                    select: { contentJson: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  const coursesWithProgress = courses.map((course) => ({
    id: course.id,
    title: course.title,
    summary: course.summary,
    orderingMode: course.orderingMode,
    scope: course.scope,
    createdAt: course.createdAt.toISOString(),
    progress: calculateProgress(course.phases)
  }));

  return (
    <div className="relative mx-auto w-full max-w-[1400px] space-y-4 lg:min-h-[calc(100vh-4rem)]">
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
