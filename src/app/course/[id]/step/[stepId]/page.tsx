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

export default async function StepPage({ params }: Props) {
  const { id, stepId } = await params;

  const step = await prisma.step.findUnique({
    where: { id: stepId },
    include: {
      lessonNodes: {
        orderBy: { order: "asc" },
        include: {
          content: true,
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
      },
      phase: {
        include: {
          course: {
            include: {
              phases: {
                orderBy: { order: "asc" },
                include: {
                  steps: {
                    include: {
                      lessonNodes: true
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
        lessonNodes={step.lessonNodes.map((node) => ({
          id: node.id,
          title: node.title,
          objective: node.objective,
          order: node.order,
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
        isCompleted={step.isCompleted}
        isUnlocked={isUnlocked}
      />
    </div>
  );
}
