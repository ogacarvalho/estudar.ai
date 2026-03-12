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
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-sm uppercase tracking-wide text-muted">Novo curso</p>
        <h1 className="text-3xl font-semibold">O que voce quer aprender hoje?</h1>
        <p className="mt-2 text-sm text-muted">
          Descreva livremente seu objetivo. Depois escolha se deseja foco em base solida ou mercado.
        </p>
      </header>

      <NewCourseInput />

      <CourseLibrary courses={coursesWithProgress} />
    </div>
  );
}
