import { generateLessonContentController } from "@/modules/learning/presentation/http/controllers/generate-lesson-content.controller";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return generateLessonContentController(request, id);
}
