import { NextResponse } from "next/server";
import { isPhaseUnlocked } from "@/lib/course-access";
import { prisma } from "@/lib/db/prisma";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;

    const step = await prisma.step.findUnique({
      where: { id },
      include: { phase: true }
    });

    if (!step) {
      return NextResponse.json({ error: "Etapa nao encontrada." }, { status: 404 });
    }

    const unlocked = await isPhaseUnlocked(step.phaseId);
    if (!unlocked) {
      return NextResponse.json(
        { error: "Fase bloqueada. Conclua a fase anterior primeiro." },
        { status: 400 }
      );
    }

    const updated = await prisma.step.update({
      where: { id },
      data: { isCompleted: true }
    });

    return NextResponse.json({ step: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao concluir etapa.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
