import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { calculateProgress, getUnlockedPhaseOrder } from "@/lib/progress";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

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
    return NextResponse.json({ error: "Curso nao encontrado." }, { status: 404 });
  }

  const unlockedOrder = getUnlockedPhaseOrder(course.phases);
  const progress = calculateProgress(course.phases);

  const enriched = {
    ...course,
    progress,
    phases: course.phases.map((phase) => ({
      ...phase,
      isUnlocked: phase.order <= unlockedOrder
    }))
  };

  return NextResponse.json({ course: enriched });
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const existing = await prisma.course.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ error: "Curso nao encontrado." }, { status: 404 });
  }

  await prisma.course.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
