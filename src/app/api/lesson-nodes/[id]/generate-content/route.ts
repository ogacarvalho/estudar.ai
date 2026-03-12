import { NextResponse } from "next/server";
import { parseAISelection } from "@/lib/validation/course";
import { generateLessonNode } from "@/lib/content-generation/generate-lesson-node";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const ai = parseAISelection(body.ai);
    const content = await generateLessonNode(id, ai);
    return NextResponse.json({ content });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao gerar conteudo.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
