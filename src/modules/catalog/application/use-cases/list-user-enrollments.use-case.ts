import type { EnrollmentListResult, EnrollmentRepositoryPort } from "@/modules/catalog/application/ports/enrollment-repository.port";
import { validationError } from "@/shared/kernel/http-error-mapper";

export type ListUserEnrollmentsInput = {
  userId: string;
  page?: number;
  pageSize?: number;
};

export class ListUserEnrollmentsUseCase {
  constructor(private readonly repository: EnrollmentRepositoryPort) {}

  async execute(input: ListUserEnrollmentsInput): Promise<EnrollmentListResult> {
    const userId = input.userId.trim();
    if (!userId) throw validationError("userId obrigatorio.");

    const page = Math.max(1, input.page ?? 1);
    const pageSize = Math.min(60, Math.max(1, input.pageSize ?? 20));

    return this.repository.listUserEnrollments({
      userId,
      page,
      pageSize
    });
  }
}
