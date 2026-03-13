import type { AIProviderName, CourseScope, GenerateCourseInput, OrderingMode } from "@/lib/types/course";
import { validationError } from "@/shared/kernel/http-error-mapper";

function isOrderingMode(value: string): value is OrderingMode {
  return value === "foundational" || value === "market";
}

function isCourseScope(value: string): value is CourseScope {
  return value === "small" || value === "medium" || value === "large";
}

function isAIProvider(value: string): value is AIProviderName {
  return value === "openai" || value === "ollama" || value === "mock";
}

export function parseCreateCourseInput(body: unknown): GenerateCourseInput {
  const payload = body as Record<string, unknown>;
  const prompt = String(payload?.prompt ?? "").trim();
  const orderingModeRaw = payload?.orderingMode;
  const scopeRaw = String(payload?.scope ?? "").trim();

  if (!prompt || prompt.length < 4) {
    throw validationError("Prompt deve ter ao menos 4 caracteres.");
  }

  if (!isCourseScope(scopeRaw)) {
    throw validationError("scope deve ser 'small', 'medium' ou 'large'.");
  }

  let orderingMode: OrderingMode | undefined;
  if (orderingModeRaw !== undefined && orderingModeRaw !== null && String(orderingModeRaw).trim() !== "") {
    const parsed = String(orderingModeRaw).trim();
    if (!isOrderingMode(parsed)) {
      throw validationError("orderingMode deve ser 'foundational' ou 'market'.");
    }
    orderingMode = parsed;
  }

  const aiRaw = payload?.ai;
  let ai: GenerateCourseInput["ai"] | undefined = undefined;
  if (aiRaw !== undefined && aiRaw !== null) {
    if (typeof aiRaw !== "object") {
      throw validationError("ai invalido.");
    }
    const aiPayload = aiRaw as Record<string, unknown>;
    const providerRaw = aiPayload.provider ? String(aiPayload.provider).trim() : undefined;
    const modelRaw = aiPayload.model ? String(aiPayload.model).trim() : undefined;

    if (providerRaw && !isAIProvider(providerRaw)) {
      throw validationError("ai.provider deve ser 'openai', 'ollama' ou 'mock'.");
    }
    if (modelRaw && modelRaw.length < 2) {
      throw validationError("ai.model invalido.");
    }

    ai = {
      provider: providerRaw as AIProviderName | undefined,
      model: modelRaw
    };
  }

  return { prompt, orderingMode, scope: scopeRaw, ai };
}
