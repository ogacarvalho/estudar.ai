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
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <div className="lg:hidden">
        <details className="rounded-2xl border border-zinc-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)]">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold">Meus cursos</summary>
          <div className="border-t border-zinc-100 p-4">
            <CourseLibrary courses={coursesWithProgress} />
          </div>
        </details>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-8 rounded-3xl border border-zinc-200 bg-white p-4 shadow-[0_16px_40px_rgba(15,23,42,0.08)]">
            <CourseLibrary courses={coursesWithProgress} />
          </div>
        </aside>

        <section className="space-y-4">
          <header className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-[0_16px_40px_rgba(15,23,42,0.08)]">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Novo curso</p>
            <h1 className="mt-1 text-3xl font-semibold">O que estudar agora?</h1>
          </header>

          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-[0_16px_40px_rgba(15,23,42,0.08)]">
            <NewCourseInput />
          </div>
        </section>
      </div>
    </div>
  );
}
