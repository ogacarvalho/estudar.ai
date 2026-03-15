import { getGenerationJobController } from "@/modules/generation/presentation/http/controllers/get-generation-job.controller";
import { parseGenerationJobIdInput } from "@/modules/generation/presentation/http/dto/generation-job-id.input";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const jobId = parseGenerationJobIdInput(id);
    return getGenerationJobController(jobId);
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
