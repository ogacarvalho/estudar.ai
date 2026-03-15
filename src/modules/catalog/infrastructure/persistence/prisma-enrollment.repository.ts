import { AppError } from "@/shared/kernel/app-error";
import { prisma } from "@/shared/infra/prisma/client";
import { validationError } from "@/shared/kernel/http-error-mapper";
import type {
  EnrollmentDetail,
  EnrollmentListResult,
  EnrollmentRepositoryPort,
  EnrollmentSummary,
  EnsureEnrollmentInput,
  UpdateLessonProgressInput,
  UpdateLessonProgressResult
} from "@/modules/catalog/application/ports/enrollment-repository.port";

function toEnrollmentSummary(
  enrollment: {
    id: string;
    userId: string;
    courseVariantId: string;
    progressPercent: number;
    lastLessonId: string | null;
    startedAt: Date;
    completedAt: Date | null;
    updatedAt: Date;
    courseVariant: {
      id: string;
      title: string;
      language: "pt" | "en" | "es";
      level: "basic" | "medium" | "advanced";
      family: { slug: string };
      currentVersion: {
        status: "draft" | "partial" | "published" | "archived" | "failed";
        modules: Array<{ _count: { lessons: number } }>;
      } | null;
    };
  }
): EnrollmentSummary {
  const lessonCount =
    enrollment.courseVariant.currentVersion?.modules.reduce((sum, module) => sum + module._count.lessons, 0) ?? 0;

  return {
    id: enrollment.id,
    userId: enrollment.userId,
    courseVariantId: enrollment.courseVariantId,
    progressPercent: enrollment.progressPercent,
    lastLessonId: enrollment.lastLessonId,
    startedAt: enrollment.startedAt.toISOString(),
    completedAt: enrollment.completedAt ? enrollment.completedAt.toISOString() : null,
    updatedAt: enrollment.updatedAt.toISOString(),
    course: {
      variantId: enrollment.courseVariant.id,
      familySlug: enrollment.courseVariant.family.slug,
      title: enrollment.courseVariant.title,
      language: enrollment.courseVariant.language,
      level: enrollment.courseVariant.level,
      versionStatus: enrollment.courseVariant.currentVersion?.status ?? "draft",
      lessonCount
    }
  };
}

function toEnrollmentDetail(
  enrollment: {
    id: string;
    userId: string;
    courseVariantId: string;
    progressPercent: number;
    lastLessonId: string | null;
    startedAt: Date;
    completedAt: Date | null;
    updatedAt: Date;
    courseVariant: {
      id: string;
      title: string;
      language: "pt" | "en" | "es";
      level: "basic" | "medium" | "advanced";
      family: { slug: string };
      currentVersion: {
        status: "draft" | "partial" | "published" | "archived" | "failed";
        modules: Array<{ _count: { lessons: number } }>;
      } | null;
    };
    lessonProgress: Array<{
      lessonId: string;
      status: "not_started" | "in_progress" | "completed";
      consumedSeconds: number;
      completedAt: Date | null;
    }>;
  }
): EnrollmentDetail {
  const summary = toEnrollmentSummary(enrollment);
  return {
    ...summary,
    lessonProgress: enrollment.lessonProgress.map((item) => ({
      lessonId: item.lessonId,
      status: item.status,
      consumedSeconds: item.consumedSeconds,
      completedAt: item.completedAt ? item.completedAt.toISOString() : null
    }))
  };
}

export class PrismaEnrollmentRepository implements EnrollmentRepositoryPort {
  async ensureEnrollment(input: EnsureEnrollmentInput): Promise<EnrollmentSummary> {
    const variant = await prisma.courseVariant.findFirst({
      where: {
        id: input.courseVariantId,
        status: "active",
        currentVersion: {
          is: {
            status: { in: ["partial", "published"] }
          }
        }
      },
      select: { id: true }
    });

    if (!variant) {
      throw new AppError({
        code: "NOT_FOUND",
        message: "Variante de curso publicada nao encontrada.",
        statusCode: 404
      });
    }

    const enrollment = await prisma.userCourseEnrollment.upsert({
      where: {
        userId_courseVariantId: {
          userId: input.userId,
          courseVariantId: input.courseVariantId
        }
      },
      create: {
        userId: input.userId,
        courseVariantId: input.courseVariantId
      },
      update: {},
      include: {
        courseVariant: {
          select: {
            id: true,
            title: true,
            language: true,
            level: true,
            family: { select: { slug: true } },
            currentVersion: {
              select: {
                status: true,
                modules: { select: { _count: { select: { lessons: true } } } }
              }
            }
          }
        }
      }
    });

    return toEnrollmentSummary(enrollment);
  }

  async listUserEnrollments(input: { userId: string; page: number; pageSize: number }): Promise<EnrollmentListResult> {
    const skip = (input.page - 1) * input.pageSize;

    const [total, items] = await Promise.all([
      prisma.userCourseEnrollment.count({ where: { userId: input.userId } }),
      prisma.userCourseEnrollment.findMany({
        where: { userId: input.userId },
        orderBy: { updatedAt: "desc" },
        skip,
        take: input.pageSize,
        include: {
          courseVariant: {
            select: {
              id: true,
              title: true,
              language: true,
              level: true,
              family: { select: { slug: true } },
              currentVersion: {
                select: {
                  status: true,
                  modules: { select: { _count: { select: { lessons: true } } } }
                }
              }
            }
          }
        }
      })
    ]);

    return {
      items: items.map(toEnrollmentSummary),
      total,
      page: input.page,
      pageSize: input.pageSize,
      totalPages: Math.max(1, Math.ceil(total / input.pageSize))
    };
  }

  async getEnrollmentByVariant(input: { userId: string; courseVariantId: string }): Promise<EnrollmentDetail | null> {
    const enrollment = await prisma.userCourseEnrollment.findFirst({
      where: {
        userId: input.userId,
        courseVariantId: input.courseVariantId
      },
      include: {
        courseVariant: {
          select: {
            id: true,
            title: true,
            language: true,
            level: true,
            family: { select: { slug: true } },
            currentVersion: {
              select: {
                status: true,
                modules: { select: { _count: { select: { lessons: true } } } }
              }
            }
          }
        },
        lessonProgress: {
          select: {
            lessonId: true,
            status: true,
            consumedSeconds: true,
            completedAt: true
          }
        }
      }
    });

    if (!enrollment) return null;
    return toEnrollmentDetail(enrollment);
  }

  async updateLessonProgress(input: UpdateLessonProgressInput): Promise<UpdateLessonProgressResult> {
    return prisma.$transaction(async (tx) => {
      const enrollment = await tx.userCourseEnrollment.findFirst({
        where: {
          id: input.enrollmentId,
          userId: input.userId
        },
        include: {
          courseVariant: {
            include: {
              currentVersion: {
                include: {
                  modules: {
                    include: {
                      lessons: {
                        select: {
                          id: true,
                          status: true
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      });

      if (!enrollment) {
        throw new AppError({
          code: "NOT_FOUND",
          message: "Enrollment nao encontrado.",
          statusCode: 404
        });
      }

      const lessonIds = (enrollment.courseVariant.currentVersion?.modules ?? [])
        .flatMap((module) => module.lessons)
        .filter((lesson) => lesson.status !== "archived")
        .map((lesson) => lesson.id);

      if (!lessonIds.includes(input.lessonId)) {
        throw validationError("lessonId nao pertence ao curso da matricula.");
      }

      const current = await tx.userLessonProgress.findUnique({
        where: {
          enrollmentId_lessonId: {
            enrollmentId: input.enrollmentId,
            lessonId: input.lessonId
          }
        },
        select: { consumedSeconds: true }
      });

      const nextConsumedSeconds =
        input.consumedSeconds === undefined
          ? current?.consumedSeconds ?? 0
          : Math.max(current?.consumedSeconds ?? 0, input.consumedSeconds);

      const nextStatus = input.status ?? "in_progress";
      const lessonProgress = await tx.userLessonProgress.upsert({
        where: {
          enrollmentId_lessonId: {
            enrollmentId: input.enrollmentId,
            lessonId: input.lessonId
          }
        },
        create: {
          enrollmentId: input.enrollmentId,
          lessonId: input.lessonId,
          status: nextStatus,
          consumedSeconds: nextConsumedSeconds,
          completedAt: nextStatus === "completed" ? new Date() : null
        },
        update: {
          status: nextStatus,
          consumedSeconds: nextConsumedSeconds,
          completedAt: nextStatus === "completed" ? new Date() : null
        }
      });

      const completedCount = await tx.userLessonProgress.count({
        where: {
          enrollmentId: input.enrollmentId,
          status: "completed",
          lessonId: { in: lessonIds }
        }
      });

      const progressPercent = lessonIds.length === 0 ? 0 : Math.round((completedCount / lessonIds.length) * 100);
      const enrollmentCompletedAt = progressPercent >= 100 ? new Date() : null;

      await tx.userCourseEnrollment.update({
        where: { id: input.enrollmentId },
        data: {
          progressPercent,
          lastLessonId: input.lessonId,
          completedAt: enrollmentCompletedAt
        }
      });

      return {
        enrollmentId: input.enrollmentId,
        lessonId: input.lessonId,
        status: lessonProgress.status,
        consumedSeconds: lessonProgress.consumedSeconds,
        progressPercent,
        completedAt: lessonProgress.completedAt ? lessonProgress.completedAt.toISOString() : null
      };
    });
  }
}
