import { NextResponse } from "next/server";
import { generateStepSubsteps } from "@/lib/course-generation/generate-step-substeps";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const lessonNodes = await generateStepSubsteps(id);
    return NextResponse.json({ lessonNodes });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao gerar subetapas.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
