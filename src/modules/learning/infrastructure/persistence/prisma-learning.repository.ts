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
}

