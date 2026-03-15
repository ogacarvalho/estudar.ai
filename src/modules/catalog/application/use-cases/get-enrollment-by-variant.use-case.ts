import type { EnrollmentDetail, EnrollmentRepositoryPort } from "@/modules/catalog/application/ports/enrollment-repository.port";
import { validationError } from "@/shared/kernel/http-error-mapper";

export class GetEnrollmentByVariantUseCase {
  constructor(private readonly repository: EnrollmentRepositoryPort) {}

  async execute(input: { userId: string; courseVariantId: string }): Promise<EnrollmentDetail | null> {
    const userId = input.userId.trim();
    const courseVariantId = input.courseVariantId.trim();

    if (!userId) throw validationError("userId obrigatorio.");
    if (!courseVariantId) throw validationError("courseVariantId obrigatorio.");

    return this.repository.getEnrollmentByVariant({ userId, courseVariantId });
  }
}
