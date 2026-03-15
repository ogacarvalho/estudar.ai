import type { AIProvider } from "@/lib/ai/provider";
import {
  buildCoursePlanPrompt,
  buildStepSubstepsPrompt,
  buildStructuredLessonPrompt
} from "@/lib/ai/prompt-center";
import { logAiDebug, logModelInputPayload } from "@/lib/ai/ai-logger";
import type { CoursePlan, CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";
import type { LessonContent, LessonImagePlan } from "@/lib/types/lesson";
import { normalizeLessonImagePlan } from "@/modules/learning/domain/services/lesson-image-plan";
import { createModelAudit } from "@/shared/infra/audit/model-audit";

const BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

async function callOllama(prompt: string, model: string): Promise<string> {
  const requestPayload = { model, prompt, stream: false };
  logModelInputPayload("OLLAMA.GENERATE", {
    provider: "ollama",
    model,
    endpoint: `${BASE_URL}/api/generate`,
    payload: requestPayload
  });
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestPayload)
    });
  } catch (error) {
    await createModelAudit({
      stage: "ollama.generate",
      provider: "ollama",
      model,
      endpoint: `${BASE_URL}/api/generate`,
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: { networkError: true },
      errorMessage: error instanceof Error ? error.message : "Falha de rede ao chamar Ollama."
    });
    throw error;
  }

  if (!response.ok) {
    const msg = await response.text();
    await createModelAudit({
      stage: "ollama.generate",
      provider: "ollama",
      model,
      endpoint: `${BASE_URL}/api/generate`,
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: { status: response.status, statusText: response.statusText, body: msg },
      errorMessage: `Ollama error: ${msg}`
    });
    throw new Error(`Ollama error: ${msg}`);
  }

  const data = (await response.json()) as { response?: string };
  if (!data.response) {
    await createModelAudit({
      stage: "ollama.generate",
      provider: "ollama",
      model,
      endpoint: `${BASE_URL}/api/generate`,
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: data,
      errorMessage: "Ollama retornou resposta vazia."
    });
    throw new Error("Ollama retornou resposta vazia.");
  }

  await createModelAudit({
    stage: "ollama.generate",
    provider: "ollama",
    model,
    endpoint: `${BASE_URL}/api/generate`,
    status: "succeeded",
    latencyMs: Date.now() - startedAt,
    inputPayload: requestPayload,
    outputPayload: data
  });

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
    logAiDebug("COURSE_PLAN.INPUT_PROMPT", { model: this.model, prompt });

    const raw = await callOllama(prompt, this.model);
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

    const raw = await callOllama(prompt, this.model);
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

    const raw = await callOllama(prompt, this.model);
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
