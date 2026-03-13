import type { AIProvider } from "@/lib/ai/provider";
import {
  buildCoursePlanPrompt,
  buildStepSubstepsPrompt,
  buildStructuredLessonPrompt
} from "@/lib/ai/prompt-center";
import type { CoursePlan, CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

function extractOutputText(data: OpenAIResponse): string {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const chunks =
    data.output
      ?.flatMap((item) => item.content ?? [])
      .filter((part) => part.type === "output_text" && typeof part.text === "string")
      .map((part) => part.text!.trim())
      .filter(Boolean) ?? [];

  return chunks.join("\n").trim();
}

async function callOpenAI(prompt: string, model: string): Promise<string> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY nao configurada no ambiente.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model,
      input: prompt,
      text: { format: { type: "text" } }
    })
  });

  if (!response.ok) {
    const msg = await response.text();
    throw new Error(`OpenAI error: ${msg}`);
  }

  const data = (await response.json()) as OpenAIResponse;
  const text = extractOutputText(data);

  if (!text) {
    throw new Error("OpenAI retornou resposta vazia.");
  }

  return text;
}

function extractJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");

  if (start < 0 || end < 0) {
    throw new Error("Nao foi possivel extrair JSON da resposta da OpenAI.");
  }

  return JSON.parse(trimmed.slice(start, end + 1)) as T;
}

export class OpenAIProvider implements AIProvider {
  constructor(private readonly model: string) {}

  async generateCoursePlan(input: {
    prompt: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
  }): Promise<CoursePlan> {
    const prompt = buildCoursePlanPrompt(input);

    if (this.model.startsWith("gpt-5")) {
      console.log(`[${this.model}][ROADMAP][INPUT_PROMPT]`);
      console.log(prompt);
    }

    const raw = await callOpenAI(prompt, this.model);

    if (this.model.startsWith("gpt-5")) {
      console.log(`[${this.model}][ROADMAP][OUTPUT_RAW]`);
      console.log(raw);
    }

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

    const raw = await callOpenAI(prompt, this.model);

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

    const raw = await callOpenAI(prompt, this.model);

    console.log(`[${this.model}][STEP_CONTENT][OUTPUT_RAW]`);
    console.log(raw);

    const lesson = extractJson<LessonContent>(raw);
    return { lesson, raw };
  }
}
