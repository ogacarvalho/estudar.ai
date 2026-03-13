import { generateLessonContentController } from "@/modules/learning/presentation/http/controllers/generate-lesson-content.controller";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const nodeId = parseResourceId(id, "lessonNodeId");
    return generateLessonContentController(request, nodeId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
