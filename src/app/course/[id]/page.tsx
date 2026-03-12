import Link from "next/link";
import { notFound } from "next/navigation";
import { PhaseList } from "@/components/phase-list";
import { ProgressBar } from "@/components/progress-bar";
import { prisma } from "@/lib/db/prisma";
import { calculateProgress, getUnlockedPhaseOrder } from "@/lib/progress";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function CoursePage({ params }: Props) {
  const { id } = await params;

  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      phases: {
        orderBy: { order: "asc" },
        include: {
          steps: {
            orderBy: { order: "asc" },
            include: {
              lessonNodes: {
                orderBy: { order: "asc" },
                include: { content: true }
              }
            }
          }
        }
      }
    }
  });

  if (!course) {
    notFound();
  }

  const unlockedOrder = getUnlockedPhaseOrder(course.phases);
  const progress = calculateProgress(course.phases);

  return (
    <div className="space-y-6">
      <Link href="/" className="text-sm text-muted hover:text-ink">
        ← Voltar para novo curso
      </Link>

      <header className="rounded-2xl border border-zinc-200 bg-white p-6">
        <p className="text-xs uppercase tracking-wide text-muted">
          Modo: {course.orderingMode === "foundational" ? "Base solida" : "Mercado de trabalho"}
        </p>
        <p className="mt-1 text-xs uppercase tracking-wide text-muted">
          Scope: {course.scope} {course.inferredOrderingMode ? "(inferido automaticamente)" : "(manual)"}
        </p>
        <h1 className="mt-1 text-3xl font-semibold">{course.title}</h1>
        <p className="mt-3 text-sm text-muted">{course.summary}</p>
      </header>

      <ProgressBar
        completed={progress.completedSteps}
        total={progress.totalSteps}
        percent={progress.percent}
      />

      <PhaseList
        courseId={course.id}
        phases={course.phases.map((phase) => ({
          ...phase,
          isUnlocked: phase.order <= unlockedOrder
        }))}
      />
    </div>
  );
}
