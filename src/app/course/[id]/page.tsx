import { notFound } from "next/navigation";
import { CoursePageShell } from "@/components/course-page-shell";
import { prisma } from "@/lib/db/prisma";
import { calculateProgress, getUnlockedPhaseOrder } from "@/modules/learning/domain/policies/progress.policy";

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
    <CoursePageShell
      courseId={course.id}
      courseTitle={course.title}
      courseSummary={course.summary}
      progress={progress}
      phases={course.phases.map((phase) => ({
        ...phase,
        isUnlocked: phase.order <= unlockedOrder
      }))}
    />
  );
}
