import { completeStepController } from "@/modules/learning/presentation/http/controllers/complete-step.controller";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { parseResourceId } from "@/shared/validation/parse-id";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const stepId = parseResourceId(id, "stepId");
    return completeStepController(stepId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
