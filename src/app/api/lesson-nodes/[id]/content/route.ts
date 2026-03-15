import { getLessonNodeContentController } from "@/modules/learning/presentation/http/controllers/get-lesson-node-content.controller";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const nodeId = parseResourceId(id, "lessonNodeId");
    return getLessonNodeContentController(nodeId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
