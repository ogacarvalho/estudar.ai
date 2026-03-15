import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse } from "@/shared/kernel/http-error-mapper";
import { updateLessonProgressController } from "@/modules/catalog/presentation/http/controllers/update-lesson-progress.controller";

export async function POST(request: Request, context: { params: Promise<{ enrollmentId: string }> }) {
  try {
    const { enrollmentId } = await context.params;
    const parsedEnrollmentId = parseResourceId(enrollmentId, "enrollmentId");
    return updateLessonProgressController(request, { enrollmentId: parsedEnrollmentId });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
