import type {
  EnrollmentRepositoryPort,
  UpdateLessonProgressResult
} from "@/modules/catalog/application/ports/enrollment-repository.port";
import { validationError } from "@/shared/kernel/http-error-mapper";

export type UpdateUserLessonProgressInput = {
  enrollmentId: string;
  userId: string;
  lessonId: string;
  status?: "not_started" | "in_progress" | "completed";
  consumedSeconds?: number;
};

export class UpdateUserLessonProgressUseCase {
  constructor(private readonly repository: EnrollmentRepositoryPort) {}

  async execute(input: UpdateUserLessonProgressInput): Promise<UpdateLessonProgressResult> {
    const enrollmentId = input.enrollmentId.trim();
    const userId = input.userId.trim();
    const lessonId = input.lessonId.trim();

    if (!enrollmentId) throw validationError("enrollmentId obrigatorio.");
    if (!userId) throw validationError("userId obrigatorio.");
    if (!lessonId) throw validationError("lessonId obrigatorio.");
    if (input.consumedSeconds !== undefined && input.consumedSeconds < 0) {
      throw validationError("consumedSeconds deve ser maior ou igual a 0.");
    }

    return this.repository.updateLessonProgress({
      enrollmentId,
      userId,
      lessonId,
      status: input.status,
      consumedSeconds: input.consumedSeconds
    });
  }
}
