import { prisma } from "@/shared/infra/prisma/client";
import type { LearningRepositoryPort, LessonNodeForContent, StepForSubsteps } from "@/modules/learning/application/ports/learning-repository.port";

export class PrismaLearningRepository implements LearningRepositoryPort {
  async findStepForSubsteps(stepId: string): Promise<StepForSubsteps | null> {
    return prisma.step.findUnique({
      where: { id: stepId },
      include: {
        lessonNodes: {
          orderBy: { order: "asc" },
          include: { content: true }
        },
        phase: {
          include: {
            course: {
              include: {
                phases: {
                  orderBy: { order: "asc" },
                  include: {
                    steps: {
                      select: { isCompleted: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });
  }

  async upsertLessonNodes(
    stepId: string,
    nodes: Array<{
      title: string;
      objective: string;
      depth: "light" | "normal" | "deep";
      expectedConcepts: string[];
      order: number;
    }>
  ): Promise<void> {
    await prisma.$transaction(
      nodes.map((node) =>
        prisma.lessonNode.upsert({
          where: {
            stepId_order: {
              stepId,
              order: node.order
            }
          },
          create: {
            stepId,
            title: node.title,
            objective: node.objective,
            depth: node.depth,
            expectedConcepts: node.expectedConcepts,
            order: node.order
          },
          update: {
            title: node.title,
            objective: node.objective,
            depth: node.depth,
            expectedConcepts: node.expectedConcepts
          }
        })
      )
    );
  }

  async listLessonNodesByStepId(stepId: string): Promise<StepForSubsteps["lessonNodes"]> {
    const step = await prisma.step.findUnique({
      where: { id: stepId },
      include: {
        lessonNodes: {
          orderBy: { order: "asc" },
          include: { content: true }
        }
      }
    });

    return step?.lessonNodes ?? [];
  }

  async tryStartSubstepsGeneration(stepId: string): Promise<boolean> {
    const updated = await prisma.step.updateMany({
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
    await prisma.step.update({
      where: { id: stepId },
      data: {
        substepsGenerationStatus: "succeeded",
        substepsGenerationError: null,
        substepsGenerationAt: new Date()
      }
    });
  }

  async markSubstepsGenerationFailed(stepId: string, errorMessage: string): Promise<void> {
    await prisma.step.update({
      where: { id: stepId },
      data: {
        substepsGenerationStatus: "failed",
        substepsGenerationError: errorMessage.slice(0, 500),
        substepsGenerationAt: new Date()
      }
    });
  }

  async findLessonNodeForContent(nodeId: string): Promise<LessonNodeForContent | null> {
    return prisma.lessonNode.findUnique({
      where: { id: nodeId },
      include: {
        content: true,
        step: {
          include: {
            phase: {
              include: {
                course: {
                  include: {
                    phases: {
                      orderBy: { order: "asc" },
                      include: {
                        steps: {
                          select: { isCompleted: true }
                        }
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
  }

  async upsertLessonContent(input: {
    lessonNodeId: string;
    lesson: {
      title: string;
      objective: string;
      blocks: import("@/lib/types/lesson").LessonBlock[];
    };
    raw: string;
  }): Promise<{
    id: string;
    lessonNodeId: string;
    contentJson: {
      title: string;
      objective: string;
      blocks: import("@/lib/types/lesson").LessonBlock[];
    };
    contentRaw: string | null;
    version: number;
    generatedAt: Date;
  }> {
    const persisted = await prisma.lessonContent.upsert({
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
      contentJson: persisted.contentJson as import("@/lib/types/lesson").LessonContent,
      contentRaw: persisted.contentRaw,
      version: persisted.version,
      generatedAt: persisted.generatedAt
    };
  }

  async tryStartLessonContentGeneration(nodeId: string): Promise<boolean> {
    const updated = await prisma.lessonNode.updateMany({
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
    await prisma.lessonNode.update({
      where: { id: nodeId },
      data: {
        contentGenerationStatus: "succeeded",
        contentGenerationError: null,
        contentGenerationAt: new Date()
      }
    });
  }

  async markLessonContentGenerationFailed(nodeId: string, errorMessage: string): Promise<void> {
    await prisma.lessonNode.update({
      where: { id: nodeId },
      data: {
        contentGenerationStatus: "failed",
        contentGenerationError: errorMessage.slice(0, 500),
        contentGenerationAt: new Date()
      }
    });
  }

  async findStepForCompletion(stepId: string): Promise<{
    id: string;
    phaseId: string;
    isCompleted: boolean;
    lessonNodes: Array<{ id: string; content: { id: string } | null }>;
    phase: {
      id: string;
      course: {
        id: string;
        phases: Array<{
          id: string;
          order: number;
          steps: Array<{ isCompleted: boolean }>;
        }>;
      };
    };
  } | null> {
    return prisma.step.findUnique({
      where: { id: stepId },
      include: {
        lessonNodes: {
          select: {
            id: true,
            content: {
              select: {
                id: true
              }
            }
          }
        },
        phase: {
          include: {
            course: {
              include: {
                phases: {
                  orderBy: { order: "asc" },
                  include: {
                    steps: {
                      select: { isCompleted: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });
  }

  async markStepCompleted(stepId: string): Promise<{
    id: string;
    phaseId: string;
    title: string;
    description: string;
    objective: string;
    order: number;
    isCompleted: boolean;
  }> {
    return prisma.step.update({
      where: { id: stepId },
      data: { isCompleted: true },
      select: {
        id: true,
        phaseId: true,
        title: true,
        description: true,
        objective: true,
        order: true,
        isCompleted: true
      }
    });
  }
}
