import { prisma } from "@/lib/db/prisma";
import {
  buildCoursePlan,
  enrichCoursePlanWithSubsteps
} from "@/lib/course-generation/build-course-plan";
import { expandPhases } from "@/lib/course-generation/expand-phases";
import { expandSteps } from "@/lib/course-generation/expand-steps";
import { expandSubSteps } from "@/lib/course-generation/expand-substeps";
import { inferIntent } from "@/lib/course-generation/infer-intent";
import { inferOrderingMode } from "@/lib/course-generation/infer-ordering-mode";
import { validateCoursePlan } from "@/lib/course-generation/validate-course-plan";
import type { GenerateCourseInput } from "@/lib/types/course";

const COURSE_STRUCTURE_AI = {
  provider: "openai" as const,
  model: "gpt-5"
};

const COURSE_SUBSTEPS_AI = {
  provider: "openai" as const,
  model: "gpt-4.1-mini"
};

export async function createCourse(input: GenerateCourseInput) {
  const intent = inferIntent(input.prompt);
  const orderingInference = inferOrderingMode(intent, input.orderingMode);
  const scope = input.scope;

  const rawPlan = await buildCoursePlan({
    prompt: intent.normalizedPrompt,
    orderingMode: orderingInference.mode,
    scope,
    ai: COURSE_STRUCTURE_AI
  });

  const expandedPhases = expandPhases(rawPlan);
  const expandedSteps = expandSteps(expandedPhases);
  const iteratedSubSteps = await enrichCoursePlanWithSubsteps(expandedSteps, COURSE_SUBSTEPS_AI);
  const expandedSubSteps = expandSubSteps(iteratedSubSteps);
  const plan = validateCoursePlan(expandedSubSteps);

  return prisma.course.create({
    data: {
      title: plan.title,
      summary: plan.summary,
      prompt: input.prompt,
      orderingMode: plan.orderingMode,
      inferredOrderingMode: input.orderingMode ? null : orderingInference.mode,
      scope: plan.scope,
      status: "active",
      phases: {
        create: plan.phases.map((phase) => ({
          title: phase.title,
          description: phase.description,
          objective: phase.objective,
          estimatedDepth: phase.estimatedDepth,
          order: phase.order,
          steps: {
            create: phase.steps.map((step) => ({
              title: step.title,
              description: step.description,
              objective: step.objective,
              order: step.order,
              lessonNodes: {
                create: step.substeps.map((node, nodeIndex) => ({
                  title: node.title,
                  objective: node.objective,
                  depth: node.depth,
                  expectedConcepts: node.expectedConcepts ?? [],
                  order: nodeIndex + 1
                }))
              }
            }))
          }
        }))
      }
    },
    include: {
      phases: {
        orderBy: { order: "asc" },
        include: {
          steps: {
            orderBy: { order: "asc" },
            include: {
              lessonNodes: {
                orderBy: { order: "asc" }
              }
            }
          }
        }
      }
    }
  });
}
