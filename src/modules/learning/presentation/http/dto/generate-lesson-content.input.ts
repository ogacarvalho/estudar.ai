import type { AIProviderName, AISelection } from "@/lib/types/course";
import { validationError } from "@/shared/kernel/http-error-mapper";

function isAIProvider(value: string): value is AIProviderName {
  return value === "openai" || value === "ollama" || value === "mock";
}

export function parseGenerateLessonContentInput(body: unknown): { ai?: AISelection } {
  if (!body || typeof body !== "object") {
    return {};
  }

  const payload = body as Record<string, unknown>;
  const rawAI = payload.ai;
  if (rawAI === null || rawAI === undefined) {
    return {};
  }
  if (typeof rawAI !== "object") {
    throw validationError("ai invalido.");
  }

  const aiPayload = rawAI as Record<string, unknown>;
  const providerRaw = aiPayload.provider ? String(aiPayload.provider).trim() : undefined;
  const modelRaw = aiPayload.model ? String(aiPayload.model).trim() : undefined;

  if (providerRaw && !isAIProvider(providerRaw)) {
    throw validationError("ai.provider deve ser 'openai', 'ollama' ou 'mock'.");
  }

  if (modelRaw && modelRaw.length < 2) {
    throw validationError("ai.model invalido.");
  }

  const provider = providerRaw as AIProviderName | undefined;

  return {
    ai: {
      provider,
      model: modelRaw
    }
  };
}
