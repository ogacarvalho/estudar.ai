import type { CourseRepositoryPort } from "@/modules/courses/application/ports/course-repository.port";
import { AppError } from "@/shared/kernel/app-error";

export class DeleteCourseUseCase {
  constructor(private readonly repository: CourseRepositoryPort) {}

  async execute(courseId: string) {
    const exists = await this.repository.existsById(courseId);
    if (!exists) {
      throw new AppError({
        code: "NOT_FOUND",
        statusCode: 404,
        message: "Curso nao encontrado."
      });
    }

    await this.repository.deleteById(courseId);
    return { ok: true as const };
  }
}

