import type { EnrollmentRepositoryPort, EnrollmentSummary } from "@/modules/catalog/application/ports/enrollment-repository.port";
import { validationError } from "@/shared/kernel/http-error-mapper";

export type EnrollUserInCourseInput = {
  userId: string;
  courseVariantId: string;
};

export class EnrollUserInCourseUseCase {
  constructor(private readonly repository: EnrollmentRepositoryPort) {}

  async execute(input: EnrollUserInCourseInput): Promise<EnrollmentSummary> {
    const userId = input.userId.trim();
    const courseVariantId = input.courseVariantId.trim();

    if (!userId) throw validationError("userId obrigatorio.");
    if (!courseVariantId) throw validationError("courseVariantId obrigatorio.");

    return this.repository.ensureEnrollment({ userId, courseVariantId });
  }
}
