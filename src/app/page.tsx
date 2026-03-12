import { CourseLibrary } from "@/components/course-library";
import { NewCourseInput } from "@/components/new-course-input";
import { prisma } from "@/lib/db/prisma";
import { calculateProgress } from "@/lib/progress";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      phases: {
        include: {
          steps: {
            select: { isCompleted: true }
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

      <aside className="hidden lg:fixed lg:right-0 lg:top-0 lg:block lg:h-screen lg:z-30">
        <details className="relative h-full w-0 overflow-visible transition-[width] duration-300 ease-out open:w-[300px]">
          <summary className="absolute left-0 top-4 z-50 -translate-x-full cursor-pointer list-none rounded-l-xl border border-r-0 border-zinc-200 bg-white px-2 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-600 shadow-md transition hover:bg-zinc-50 [writing-mode:vertical-rl] [&::-webkit-details-marker]:hidden">
            Cursos
          </summary>
          <div className="h-full w-full overflow-hidden">
            <div className="h-full w-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-none rounded-l-3xl border border-zinc-200 border-r-0 bg-white p-4 transition-all duration-200 hover:border-zinc-300">
              <CourseLibrary courses={coursesWithProgress} />
            </div>
          </div>
        </details>
      </aside>

      <section className="mx-auto w-full max-w-3xl lg:flex lg:min-h-[calc(100vh-4rem)] lg:flex-col lg:justify-center">
        <NewCourseInput />
      </section>
    </div>
  );
}
