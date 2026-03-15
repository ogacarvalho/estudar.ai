import type { AIProvider } from "@/lib/ai/provider";
import {
  buildCoursePlanPrompt,
  buildStepSubstepsPrompt,
  buildStructuredLessonPrompt
} from "@/lib/ai/prompt-center";
import type { CoursePlan, CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";
import type { LessonContent, LessonImagePlan } from "@/lib/types/lesson";
import { logAiDebug, logModelInputPayload } from "@/lib/ai/ai-logger";
import { normalizeLessonImagePlan } from "@/modules/learning/domain/services/lesson-image-plan";
import { createModelAudit } from "@/shared/infra/audit/model-audit";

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

  const requestPayload = {
    model,
    input: prompt,
    text: { format: { type: "text" } }
  };
  logModelInputPayload("OPENAI.RESPONSES.CREATE", {
    provider: "openai",
    model,
    endpoint: "https://api.openai.com/v1/responses",
    payload: requestPayload
  });
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify(requestPayload)
    });
  } catch (error) {
    await createModelAudit({
      stage: "openai.responses",
      provider: "openai",
      model,
      endpoint: "https://api.openai.com/v1/responses",
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: { networkError: true },
      errorMessage: error instanceof Error ? error.message : "Falha de rede ao chamar OpenAI."
    });
    throw error;
  }

  if (!response.ok) {
    const msg = await response.text();
    await createModelAudit({
      stage: "openai.responses",
      provider: "openai",
      model,
      endpoint: "https://api.openai.com/v1/responses",
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: { status: response.status, statusText: response.statusText, body: msg },
      errorMessage: `OpenAI error: ${msg}`
    });
    throw new Error(`OpenAI error: ${msg}`);
  }

  const data = (await response.json()) as OpenAIResponse;
  const text = extractOutputText(data);

  if (!text) {
    await createModelAudit({
      stage: "openai.responses",
      provider: "openai",
      model,
      endpoint: "https://api.openai.com/v1/responses",
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: data,
      errorMessage: "OpenAI retornou resposta vazia."
    });
    throw new Error("OpenAI retornou resposta vazia.");
  }

  await createModelAudit({
    stage: "openai.responses",
    provider: "openai",
    model,
    endpoint: "https://api.openai.com/v1/responses",
    status: "succeeded",
    latencyMs: Date.now() - startedAt,
    inputPayload: requestPayload,
    outputPayload: data
  });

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

    logAiDebug("COURSE_PLAN.INPUT_PROMPT", { model: this.model, prompt });

    const raw = await callOpenAI(prompt, this.model);

    logAiDebug("COURSE_PLAN.OUTPUT_RAW", { model: this.model, raw });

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

    logAiDebug("STEP_SUBSTEPS.INPUT_PROMPT", { model: this.model, prompt });

    const raw = await callOpenAI(prompt, this.model);

    logAiDebug("STEP_SUBSTEPS.OUTPUT_RAW", { model: this.model, raw });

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
  }): Promise<{ lesson: LessonContent; imagePlan?: LessonImagePlan; raw?: string }> {
    const prompt = buildStructuredLessonPrompt(input);

    logAiDebug("STEP_CONTENT.INPUT_PROMPT", { model: this.model, prompt });

    const raw = await callOpenAI(prompt, this.model);

    logAiDebug("STEP_CONTENT.OUTPUT_RAW", { model: this.model, raw });

    const parsed = extractJson<{ title: string; objective: string; blocks: LessonContent["blocks"]; imagePlan?: unknown }>(raw);
    const lesson: LessonContent = {
      title: String(parsed.title || "").trim(),
      objective: String(parsed.objective || "").trim(),
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : []
    };
    return { lesson, imagePlan: normalizeLessonImagePlan(parsed.imagePlan), raw };
  }
}
