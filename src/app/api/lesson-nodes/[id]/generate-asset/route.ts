import { generateLessonAssetsController } from "@/modules/learning/presentation/http/controllers/generate-lesson-assets.controller";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const nodeId = parseResourceId(id, "lessonNodeId");
    return generateLessonAssetsController(nodeId, request);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
