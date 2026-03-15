import { completeStepController } from "@/modules/learning/presentation/http/controllers/complete-step.controller";
import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const stepId = parseResourceId(id, "id");
    return completeStepController(stepId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
