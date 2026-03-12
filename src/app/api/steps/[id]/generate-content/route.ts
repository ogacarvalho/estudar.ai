import { NextResponse } from "next/server";
import { generateLesson } from "@/lib/content-generation/generate-step-content";
import { parseAISelection } from "@/lib/validation/course";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const ai = parseAISelection(body.ai);
    const content = await generateLesson(id, ai);
    return NextResponse.json({ content });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao gerar conteudo.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
