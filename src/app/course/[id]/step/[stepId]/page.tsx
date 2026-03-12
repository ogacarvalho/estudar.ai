import Link from "next/link";
import { notFound } from "next/navigation";
import { StepViewer } from "@/components/step-viewer";
import { DEFAULT_AI_MODEL, DEFAULT_AI_PROVIDER } from "@/lib/ai/config";
import { prisma } from "@/lib/db/prisma";
import { getUnlockedPhaseOrder } from "@/lib/progress";
import type { LessonContent } from "@/lib/types/lesson";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; stepId: string }>;
};

export default async function StepPage({ params }: Props) {
  const { id, stepId } = await params;

  const step = await prisma.step.findUnique({
    where: { id: stepId },
    include: {
      content: true,
      phase: {
        include: {
          course: {
            include: {
              phases: {
                orderBy: { order: "asc" },
                include: {
                  steps: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!step || step.phase.courseId !== id) {
    notFound();
  }

  const unlockedOrder = getUnlockedPhaseOrder(step.phase.course.phases);
  const isUnlocked = step.phase.order <= unlockedOrder;

  return (
    <div className="space-y-6">
      <Link href={`/course/${id}`} className="text-sm text-muted hover:text-ink">
        ← Voltar para curso
      </Link>

      <StepViewer
        stepId={step.id}
        courseId={id}
        aiProvider={DEFAULT_AI_PROVIDER}
        aiModel={DEFAULT_AI_MODEL}
        title={step.title}
        description={step.description}
        objective={step.objective}
        content={(step.content?.contentJson as LessonContent | null) ?? null}
        isCompleted={step.isCompleted}
        isUnlocked={isUnlocked}
      />
    </div>
  );
}
