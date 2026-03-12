import type {
  AIProviderName,
  AISelection,
  CourseScope,
  GenerateCourseInput,
  OrderingMode
} from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

function isOrderingMode(value: string): value is OrderingMode {
  return value === "foundational" || value === "market";
}

function isAIProvider(value: string): value is AIProviderName {
  return value === "openai" || value === "ollama" || value === "mock";
}

function isCourseScope(value: string): value is CourseScope {
  return value === "small" || value === "medium" || value === "large";
}

export function parseAISelection(raw: unknown): AISelection | undefined {
  if (raw === null || raw === undefined) {
    return undefined;
  }

  const payload = raw as Record<string, unknown>;
  const provider = payload.provider ? String(payload.provider).trim() : undefined;
  const model = payload.model ? String(payload.model).trim() : undefined;

  if (provider && !isAIProvider(provider)) {
    throw new Error("ai.provider deve ser 'openai', 'ollama' ou 'mock'.");
  }

  if (model && model.length < 2) {
    throw new Error("ai.model invalido.");
  }

  const safeProvider = provider ? (provider as AIProviderName) : undefined;
  return { provider: safeProvider, model };
}

export function parseGenerateCourseInput(body: unknown): GenerateCourseInput {
  const payload = body as Record<string, unknown>;
  const prompt = String(payload?.prompt ?? "").trim();
  const orderingModeRaw = payload?.orderingMode;
  const scopeRaw = String(payload?.scope ?? "").trim();
  const ai = parseAISelection(payload?.ai);

  if (!prompt || prompt.length < 4) {
    throw new Error("Prompt deve ter ao menos 4 caracteres.");
  }

  if (!isCourseScope(scopeRaw)) {
    throw new Error("scope deve ser 'small', 'medium' ou 'large'.");
  }

  let orderingMode: OrderingMode | undefined;
  if (orderingModeRaw !== undefined && orderingModeRaw !== null && String(orderingModeRaw).trim() !== "") {
    const parsed = String(orderingModeRaw).trim();
    if (!isOrderingMode(parsed)) {
      throw new Error("orderingMode deve ser 'foundational' ou 'market'.");
    }
    orderingMode = parsed;
  }

  return { prompt, orderingMode, scope: scopeRaw, ai };
}

export function validateLesson(lesson: LessonContent): LessonContent {
  if (!lesson.title?.trim()) throw new Error("Aula invalida: title ausente.");
  if (!lesson.objective?.trim()) throw new Error("Aula invalida: objective ausente.");
  if (!lesson.introduction?.trim()) throw new Error("Aula invalida: introduction ausente.");
  if (!Array.isArray(lesson.sections) || lesson.sections.length < 2) {
    throw new Error("Aula invalida: minimo de 2 secoes.");
  }

  lesson.sections.forEach((section, index) => {
    if (!section.id?.trim() || !section.title?.trim() || !section.explanation?.trim()) {
      throw new Error(`Aula invalida: secao ${index + 1} incompleta.`);
    }
  });

  if (!lesson.summary?.trim()) throw new Error("Aula invalida: summary ausente.");
  if (!Array.isArray(lesson.checklist) || lesson.checklist.length < 3) {
    throw new Error("Aula invalida: checklist insuficiente.");
  }

  return lesson;
}
