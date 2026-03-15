import type { LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";
import type { LearningRepositoryPort } from "@/modules/learning/application/ports/learning-repository.port";
import { prisma } from "@/shared/infra/prisma/client";

const LEGACY_FRONT_USER_ID = process.env.LEGACY_FRONT_USER_ID || "legacy-front-user";

function toLessonDepth(value: "light" | "normal" | "deep"): LessonDepth {
  return value;
}

function levelToScope(level: "basic" | "medium" | "advanced"): "small" | "medium" | "large" {
  if (level === "basic") return "small";
  if (level === "advanced") return "large";
  return "medium";
}

async function buildVariantProgressPhases(input: { variantId: string; enrollmentId: string }) {
  const modules = await prisma.catalogModule.findMany({
    where: {
      courseVersion: {
        variantId: input.variantId
      }
    },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      sortOrder: true,
      lessons: {
        where: { status: { not: "archived" } },
        orderBy: { sortOrder: "asc" },
        select: { id: true }
      }
    }
  });

  const lessonIds = modules.flatMap((module) => module.lessons.map((lesson) => lesson.id));
  const completed =
    lessonIds.length === 0
      ? []
      : await prisma.userLessonProgress.findMany({
          where: {
            enrollmentId: input.enrollmentId,
            lessonId: { in: lessonIds },
            status: "completed"
          },
          select: { lessonId: true }
        });
  const completedSet = new Set(completed.map((item) => item.lessonId));

  return modules.map((module) => ({
    id: module.id,
    order: module.sortOrder,
    steps: module.lessons.map((lesson) => ({ isCompleted: completedSet.has(lesson.id) }))
  }));
}

export class PrismaLearningRepository implements LearningRepositoryPort {
  async findStepForSubsteps(stepId: string) {
    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: stepId },
      include: {
        lessonNodes: {
          orderBy: { sortOrder: "asc" },
          include: {
            content: true
          }
        },
        module: {
          include: {
            courseVersion: {
              include: {
                variant: true
              }
            }
          }
        }
      }
    });

    if (!lesson || lesson.status === "archived") return null;

    const courseVersion = lesson.module.courseVersion;
    const variant = courseVersion.variant;
    const courseTitle = courseVersion.generatedTitle || variant.title;
    const courseSummary = courseVersion.generatedSummary || variant.description;
    const enrollment = await prisma.userCourseEnrollment.upsert({
      where: {
        userId_courseVariantId: {
          userId: LEGACY_FRONT_USER_ID,
          courseVariantId: variant.id
        }
      },
      create: {
        userId: LEGACY_FRONT_USER_ID,
        courseVariantId: variant.id
      },
      update: {},
      select: { id: true }
    });

    const phases = await buildVariantProgressPhases({ variantId: variant.id, enrollmentId: enrollment.id });

    return {
      id: lesson.id,
      title: lesson.title,
      description: `Licao ${lesson.sortOrder} do modulo ${lesson.module.title}`,
      objective: lesson.title,
      order: lesson.sortOrder,
      phaseId: lesson.module.id,
      substepsGenerationStatus: lesson.substepsGenerationStatus,
      substepsGenerationError: lesson.substepsGenerationError,
      substepsGenerationAt: lesson.substepsGenerationAt,
      lessonNodes: lesson.lessonNodes.map((node) => ({
        id: node.id,
        title: node.title,
        objective: node.objective,
        order: node.sortOrder,
        depth: toLessonDepth(node.depth),
        expectedConcepts: node.expectedConcepts,
        content: node.content
          ? {
              id: node.content.id,
              contentJson: node.content.contentJson,
              contentRaw: node.content.contentRaw,
              version: node.content.version,
              generatedAt: node.content.generatedAt
            }
          : null
      })),
      phase: {
        id: lesson.module.id,
        title: lesson.module.title,
        description: lesson.module.title,
        objective: lesson.module.title,
        order: lesson.module.sortOrder,
        estimatedDepth: "normal" as LessonDepth,
        course: {
          id: variant.id,
          title: courseTitle,
          summary: courseSummary,
          orderingMode: "foundational" as const,
          scope: levelToScope(variant.level),
          phases
        }
      }
    };
  }

  async upsertLessonNodes(
    stepId: string,
    nodes: Array<{ title: string; objective: string; depth: LessonDepth; expectedConcepts: string[]; order: number }>
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.catalogLessonNode.deleteMany({ where: { lessonId: stepId } });

      if (!nodes.length) return;

      await tx.catalogLessonNode.createMany({
        data: nodes.map((node) => ({
          lessonId: stepId,
          title: node.title,
          objective: node.objective,
          sortOrder: node.order,
          depth: node.depth,
          expectedConcepts: node.expectedConcepts
        }))
      });
    });
  }

  async listLessonNodesByStepId(stepId: string) {
    const nodes = await prisma.catalogLessonNode.findMany({
      where: { lessonId: stepId },
      orderBy: { sortOrder: "asc" },
      include: { content: true }
    });

    return nodes.map((node) => ({
      id: node.id,
      title: node.title,
      objective: node.objective,
      order: node.sortOrder,
      depth: toLessonDepth(node.depth),
      expectedConcepts: node.expectedConcepts,
      content: node.content
        ? {
            id: node.content.id,
            contentJson: node.content.contentJson,
            contentRaw: node.content.contentRaw,
            version: node.content.version,
            generatedAt: node.content.generatedAt
          }
        : null
    }));
  }

  async tryStartSubstepsGeneration(stepId: string): Promise<boolean> {
    const updated = await prisma.catalogLesson.updateMany({
      where: {
        id: stepId,
        substepsGenerationStatus: { not: "running" }
      },
      data: {
        substepsGenerationStatus: "running",
        substepsGenerationError: null,
        substepsGenerationAt: new Date()
      }
    });

    return updated.count > 0;
  }

  async markSubstepsGenerationSucceeded(stepId: string): Promise<void> {
    await prisma.catalogLesson.update({
      where: { id: stepId },
      data: {
        substepsGenerationStatus: "succeeded",
        substepsGenerationError: null
      }
    });
  }

  async markSubstepsGenerationFailed(stepId: string, errorMessage: string): Promise<void> {
    await prisma.catalogLesson.update({
      where: { id: stepId },
      data: {
        substepsGenerationStatus: "failed",
        substepsGenerationError: errorMessage.slice(0, 2000)
      }
    });
  }

  async findLessonNodeForContent(nodeId: string) {
    const node = await prisma.catalogLessonNode.findUnique({
      where: { id: nodeId },
      include: {
        content: true,
        lesson: {
          include: {
            module: {
              include: {
                courseVersion: {
                  include: {
                    variant: true
                  }
                }
              }
            }
          }
        }
      }
    });

    if (!node) return null;

    const courseVersion = node.lesson.module.courseVersion;
    const variant = courseVersion.variant;
    const courseTitle = courseVersion.generatedTitle || variant.title;
    const enrollment = await prisma.userCourseEnrollment.upsert({
      where: {
        userId_courseVariantId: {
          userId: LEGACY_FRONT_USER_ID,
          courseVariantId: variant.id
        }
      },
      create: {
        userId: LEGACY_FRONT_USER_ID,
        courseVariantId: variant.id
      },
      update: {},
      select: { id: true }
    });

    const phases = await buildVariantProgressPhases({ variantId: variant.id, enrollmentId: enrollment.id });

    return {
      id: node.id,
      title: node.title,
      objective: node.objective,
      depth: toLessonDepth(node.depth),
      expectedConcepts: node.expectedConcepts,
      contentGenerationStatus: node.contentGenerationStatus,
      contentGenerationError: node.contentGenerationError,
      contentGenerationAt: node.contentGenerationAt,
      content: node.content
        ? {
            id: node.content.id,
            contentJson: node.content.contentJson,
            contentRaw: node.content.contentRaw,
            version: node.content.version,
            generatedAt: node.content.generatedAt
          }
        : null,
      step: {
        id: node.lesson.id,
        title: node.lesson.title,
        phaseId: node.lesson.module.id,
        phase: {
          id: node.lesson.module.id,
          title: node.lesson.module.title,
          course: {
            id: variant.id,
            title: courseTitle,
            phases
          }
        }
      }
    };
  }

  async upsertLessonContent(input: { lessonNodeId: string; lesson: LessonContent; raw: string }) {
    const persisted = await prisma.catalogLessonNodeContent.upsert({
      where: { lessonNodeId: input.lessonNodeId },
      create: {
        lessonNodeId: input.lessonNodeId,
        contentJson: input.lesson,
        contentRaw: input.raw,
        version: 1
      },
      update: {
        contentJson: input.lesson,
        contentRaw: input.raw,
        version: { increment: 1 },
        generatedAt: new Date()
      }
    });

    return {
      id: persisted.id,
      lessonNodeId: persisted.lessonNodeId,
      contentJson: input.lesson,
      contentRaw: persisted.contentRaw,
      version: persisted.version,
      generatedAt: persisted.generatedAt
    };
  }

  async tryStartLessonContentGeneration(nodeId: string): Promise<boolean> {
    const updated = await prisma.catalogLessonNode.updateMany({
      where: {
        id: nodeId,
        contentGenerationStatus: { not: "running" }
      },
      data: {
        contentGenerationStatus: "running",
        contentGenerationError: null,
        contentGenerationAt: new Date()
      }
    });

    return updated.count > 0;
  }

  async markLessonContentGenerationSucceeded(nodeId: string): Promise<void> {
    await prisma.catalogLessonNode.update({
      where: { id: nodeId },
      data: {
        contentGenerationStatus: "succeeded",
        contentGenerationError: null
      }
    });
  }

  async markLessonContentGenerationFailed(nodeId: string, errorMessage: string): Promise<void> {
    await prisma.catalogLessonNode.update({
      where: { id: nodeId },
      data: {
        contentGenerationStatus: "failed",
        contentGenerationError: errorMessage.slice(0, 2000)
      }
    });
  }

  async findStepForCompletion(stepId: string) {
    const lesson = await prisma.catalogLesson.findUnique({
      where: { id: stepId },
      include: {
        lessonNodes: {
          include: { content: true }
        },
        module: {
          include: {
            courseVersion: {
              include: {
                variant: true
              }
            }
          }
        }
      }
    });

    if (!lesson) return null;

    const variant = lesson.module.courseVersion.variant;
    const enrollment = await prisma.userCourseEnrollment.upsert({
      where: {
        userId_courseVariantId: {
          userId: LEGACY_FRONT_USER_ID,
          courseVariantId: variant.id
        }
      },
      create: {
        userId: LEGACY_FRONT_USER_ID,
        courseVariantId: variant.id
      },
      update: {},
      select: { id: true }
    });

    const phases = await buildVariantProgressPhases({ variantId: variant.id, enrollmentId: enrollment.id });
    const completed = await prisma.userLessonProgress.findUnique({
      where: {
        enrollmentId_lessonId: {
          enrollmentId: enrollment.id,
          lessonId: lesson.id
        }
      },
      select: { status: true }
    });

    return {
      id: lesson.id,
      phaseId: lesson.module.id,
      isCompleted: completed?.status === "completed",
      lessonNodes: lesson.lessonNodes.map((node) => ({
        id: node.id,
        content: node.content ? { id: node.content.id } : null
      })),
      phase: {
        id: lesson.module.id,
        course: {
          id: variant.id,
          phases
        }
      }
    };
  }

  async markStepCompleted(stepId: string) {
    await prisma.$transaction(async (tx) => {
      const lesson = await tx.catalogLesson.findUnique({
        where: { id: stepId },
        include: {
          module: {
            include: {
              courseVersion: {
                include: { variant: true }
              }
            }
          }
        }
      });
      if (!lesson) return;

      const variant = lesson.module.courseVersion.variant;
      const enrollment = await tx.userCourseEnrollment.upsert({
        where: {
          userId_courseVariantId: {
            userId: LEGACY_FRONT_USER_ID,
            courseVariantId: variant.id
          }
        },
        create: {
          userId: LEGACY_FRONT_USER_ID,
          courseVariantId: variant.id
        },
        update: {}
      });

      await tx.userLessonProgress.upsert({
        where: {
          enrollmentId_lessonId: {
            enrollmentId: enrollment.id,
            lessonId: lesson.id
          }
        },
        create: {
          enrollmentId: enrollment.id,
          lessonId: lesson.id,
          status: "completed",
          consumedSeconds: 0,
          completedAt: new Date()
        },
        update: {
          status: "completed",
          completedAt: new Date()
        }
      });

      const allLessons = await tx.catalogLesson.findMany({
        where: {
          module: {
            courseVersionId: lesson.module.courseVersionId
          },
          status: { not: "archived" }
        },
        select: { id: true }
      });
      const lessonIds = allLessons.map((item) => item.id);
      const completedCount = await tx.userLessonProgress.count({
        where: {
          enrollmentId: enrollment.id,
          lessonId: { in: lessonIds },
          status: "completed"
        }
      });
      const progressPercent = lessonIds.length === 0 ? 0 : Math.round((completedCount / lessonIds.length) * 100);

      await tx.userCourseEnrollment.update({
        where: { id: enrollment.id },
        data: {
          progressPercent,
          lastLessonId: lesson.id,
          completedAt: progressPercent >= 100 ? new Date() : null
        }
      });
    });

    const lesson = await prisma.catalogLesson.findUniqueOrThrow({
      where: { id: stepId },
      include: { module: true }
    });

    return {
      id: lesson.id,
      phaseId: lesson.moduleId,
      title: lesson.title,
      description: `Licao ${lesson.sortOrder} do modulo ${lesson.module.title}`,
      objective: lesson.title,
      order: lesson.sortOrder,
      isCompleted: true
    };
  }
}
