import type { AIProviderName, AISelection } from "@/lib/types/course";

export const DEFAULT_AI_PROVIDER: AIProviderName = "openai";
export const DEFAULT_AI_MODEL = "gpt-4.1-mini";

export function resolveAISelection(input?: AISelection): { provider: AIProviderName; model: string } {
  return {
    provider: input?.provider ?? DEFAULT_AI_PROVIDER,
    model: input?.model?.trim() || DEFAULT_AI_MODEL
  };
}
