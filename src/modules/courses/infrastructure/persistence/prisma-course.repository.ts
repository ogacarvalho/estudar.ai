import { prisma } from "@/shared/infra/prisma/client";
import type { CourseRecord, CourseRepositoryPort } from "@/modules/courses/application/ports/course-repository.port";

export class PrismaCourseRepository implements CourseRepositoryPort {
  async findById(courseId: string): Promise<CourseRecord | null> {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        phases: {
          orderBy: { order: "asc" },
          include: {
            steps: {
              orderBy: { order: "asc" },
              include: {
                lessonNodes: {
                  orderBy: { order: "asc" },
                  include: { content: true }
                }
              }
            }
          }
        }
      }
    });

    return course;
  }

  async existsById(courseId: string): Promise<boolean> {
    const existing = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true }
    });
    return Boolean(existing);
  }

  async deleteById(courseId: string): Promise<void> {
    await prisma.course.delete({ where: { id: courseId } });
  }
}

