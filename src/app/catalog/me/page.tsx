import Link from "next/link";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

function readParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function CatalogMePage({ searchParams }: { searchParams?: PageSearchParams }) {
  const resolved = searchParams ? await searchParams : {};
  const userId = readParam(resolved, "userId") || "demo-user";

  const enrollments = await prisma.userCourseEnrollment.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      courseVariant: {
        include: {
          currentVersion: {
            include: {
              modules: {
                include: {
                  lessons: {
                    where: { status: { not: "archived" } },
                    select: { id: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  const totalEnrollments = enrollments.length;
  const completedEnrollments = enrollments.filter((item) => item.completedAt !== null).length;
  const avgProgress =
    totalEnrollments === 0
      ? 0
      : Math.round(enrollments.reduce((sum, item) => sum + item.progressPercent, 0) / totalEnrollments);

  return (
    <main className="mx-auto w-full max-w-[1100px] space-y-6 px-4 py-6 md:px-6">
      <header className="space-y-2">
        <Link
          href={`/catalog?userId=${encodeURIComponent(userId)}`}
          className="text-sm text-zinc-600 hover:text-zinc-900"
        >
          ← Voltar ao catalogo
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">Meus Estudos</p>
        <h1 className="text-3xl font-semibold text-zinc-900">Progresso por usuario</h1>
        <p className="text-sm text-zinc-600">
          Usuario: <code>{userId}</code> • Matriculas: {totalEnrollments} • Concluidos: {completedEnrollments} •
          Progresso medio: {avgProgress}%
        </p>
      </header>

      {!enrollments.length ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
          Nenhuma matricula encontrada para este usuario.
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {enrollments.map((enrollment) => {
            const totalLessons =
              enrollment.courseVariant.currentVersion?.modules.reduce((sum, module) => sum + module.lessons.length, 0) ||
              0;

            const continueHref = enrollment.lastLessonId
              ? `/course/${enrollment.courseVariant.id}#lesson-${enrollment.lastLessonId}`
              : `/course/${enrollment.courseVariant.id}`;

            return (
              <article key={enrollment.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
                <p className="text-xs uppercase tracking-wide text-zinc-500">
                  {enrollment.courseVariant.language} • {enrollment.courseVariant.level}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-zinc-900">{enrollment.courseVariant.title}</h2>
                <p className="mt-2 text-xs text-zinc-600">
                  {enrollment.progressPercent}% • {totalLessons} licoes
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${enrollment.progressPercent}%` }} />
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <a
                    href={continueHref}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"
                  >
                    Continuar
                  </a>
                  <a
                    href={`/course/${enrollment.courseVariant.id}`}
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Abrir curso
                  </a>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
