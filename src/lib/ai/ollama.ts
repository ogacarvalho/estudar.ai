import type { AIProvider } from "@/lib/ai/provider";
import {
  buildCoursePlanPrompt,
  buildStepSubstepsPrompt,
  buildStructuredLessonPrompt
} from "@/lib/ai/prompt-center";
import type { CoursePlan, CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

const BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

async function callOllama(prompt: string, model: string): Promise<string> {
  const response = await fetch(`${BASE_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, stream: false })
  });

  if (!response.ok) {
    const msg = await response.text();
    throw new Error(`Ollama error: ${msg}`);
  }

  const data = (await response.json()) as { response?: string };
  if (!data.response) {
    throw new Error("Ollama retornou resposta vazia.");
  }

  return data.response;
}

function extractJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");

  if (start < 0 || end < 0) {
    throw new Error("Nao foi possivel extrair JSON da resposta do Ollama.");
  }

  return JSON.parse(trimmed.slice(start, end + 1)) as T;
}

export class OllamaProvider implements AIProvider {
  constructor(private readonly model: string) {}

  async generateCoursePlan(input: {
    prompt: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
  }): Promise<CoursePlan> {
    const prompt = buildCoursePlanPrompt(input);
    console.log(`[${this.model}][COURSE_PLAN][INPUT_PROMPT]`);
    console.log(prompt);

    const raw = await callOllama(prompt, this.model);
    console.log(`[${this.model}][COURSE_PLAN][OUTPUT_RAW]`);
    console.log(raw);

    const parsed = extractJson<CoursePlan>(raw);
    return {
      ...parsed,
      phases: parsed.phases.map((phase) => ({
        ...phase,
        steps: phase.steps.map((step) => ({
          ...step,
          substeps: []
        }))
      }))
    };
  }

  async generateStepSubsteps(input: {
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
  > {
    const prompt = buildStepSubstepsPrompt(input);

    console.log(`[${this.model}][STEP_SUBSTEPS][INPUT_PROMPT]`);
    console.log(prompt);

    const raw = await callOllama(prompt, this.model);

    console.log(`[${this.model}][STEP_SUBSTEPS][OUTPUT_RAW]`);
    console.log(raw);

    const parsed = extractJson<{
      substeps: Array<{ title: string; objective: string; depth?: LessonDepth; expectedConcepts?: string[] }>;
    }>(raw);

    if (!Array.isArray(parsed.substeps)) return [];

    return parsed.substeps.map((item) => ({
      title: item.title,
      objective: item.objective,
      depth: item.depth === "light" || item.depth === "deep" || item.depth === "normal" ? item.depth : "normal",
      expectedConcepts: item.expectedConcepts
    }));
  }

  async generateStructuredLesson(input: {
    courseTitle: string;
    phaseTitle: string;
    stepTitle: string;
    lessonNodeTitle: string;
    lessonNodeObjective: string;
    expectedConcepts: string[];
    lessonDepth: LessonDepth;
  }): Promise<{ lesson: LessonContent; raw?: string }> {
    const prompt = buildStructuredLessonPrompt(input);

    console.log(`[${this.model}][STEP_CONTENT][INPUT_PROMPT]`);
    console.log(prompt);

    const raw = await callOllama(prompt, this.model);

    console.log(`[${this.model}][STEP_CONTENT][OUTPUT_RAW]`);
    console.log(raw);

    const lesson = extractJson<LessonContent>(raw);
    return { lesson, raw };
  }
}
