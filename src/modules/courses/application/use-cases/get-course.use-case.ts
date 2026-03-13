import type { CourseRepositoryPort } from "@/modules/courses/application/ports/course-repository.port";
import { COURSE_ERROR_CODES } from "@/modules/courses/domain/errors/course-error-codes";
import { calculateProgress, getUnlockedPhaseOrder } from "@/modules/learning/domain/policies/progress.policy";
import { AppError } from "@/shared/kernel/app-error";

export class GetCourseUseCase {
  constructor(private readonly repository: CourseRepositoryPort) {}

  async execute(courseId: string) {
    const course = await this.repository.findById(courseId);
    if (!course) {
      throw new AppError({
        code: COURSE_ERROR_CODES.COURSE_NOT_FOUND,
        statusCode: 404,
        message: "Curso nao encontrado."
      });
    }

    const unlockedOrder = getUnlockedPhaseOrder(course.phases);
    const progress = calculateProgress(course.phases);

    return {
      course: {
        ...course,
        progress,
        phases: course.phases.map((phase) => ({
          ...phase,
          isUnlocked: phase.order <= unlockedOrder
        }))
      }
    };
  }
}
