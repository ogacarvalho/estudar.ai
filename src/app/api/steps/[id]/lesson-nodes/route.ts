import { getStepLessonNodesController } from "@/modules/learning/presentation/http/controllers/get-step-lesson-nodes.controller";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const stepId = parseResourceId(id, "stepId");
    return getStepLessonNodesController(stepId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
