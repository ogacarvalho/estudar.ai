import { resolveAISelection } from "@/lib/ai/config";
import type {
  CoursePlan,
  CourseScope,
  OrderingMode,
  AISelection,
  LessonDepth
} from "@/lib/types/course";
import type { LessonContent, LessonImagePlan } from "@/lib/types/lesson";

export interface AIProvider {
  generateCoursePlan(input: {
    prompt: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
  }): Promise<CoursePlan>;

  generateStepSubsteps(input: {
    courseTitle: string;
    courseSummary: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    phaseTitle: string;
    phaseDescription: string;
    phaseObjective: string;
    stepTitle: string;
    stepDescription: string;
    stepObjective: string;
  }): Promise<
    Array<{
      title: string;
      objective: string;
      depth: LessonDepth;
      expectedConcepts?: string[];
    }>
  >;

  generateStructuredLesson(input: {
    courseTitle: string;
    phaseTitle: string;
    stepTitle: string;
    lessonNodeTitle: string;
    lessonNodeObjective: string;
    expectedConcepts: string[];
    lessonDepth: LessonDepth;
  }): Promise<{ lesson: LessonContent; imagePlan?: LessonImagePlan; raw?: string }>;
}

const cache = new Map<string, AIProvider>();

export async function getAIProvider(selection?: AISelection): Promise<AIProvider> {
  const resolved = resolveAISelection(selection);
  const key = `${resolved.provider}:${resolved.model}`;

  if (cache.has(key)) {
    return cache.get(key)!;
  }

  if (resolved.provider === "openai") {
    const { OpenAIProvider } = await import("@/lib/ai/openai");
    const provider = new OpenAIProvider(resolved.model);
    cache.set(key, provider);
    return provider;
  }

  if (resolved.provider === "ollama") {
    const { OllamaProvider } = await import("@/lib/ai/ollama");
    const provider = new OllamaProvider(resolved.model);
    cache.set(key, provider);
    return provider;
  }

  throw new Error(`Provider de IA nao suportado: ${resolved.provider}`);
}
