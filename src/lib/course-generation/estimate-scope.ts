import type { CourseScope, IntentAnalysis } from "@/lib/types/course";

const LARGE_TERMS = ["completo", "dominar", "fluente", "senior", "sênior", "arquitetura", "full"];
const SMALL_TERMS = ["introducao", "introdução", "basico", "básico", "principios", "princípios"];

function hasAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

export function estimateScope(intent: IntentAnalysis): CourseScope {
  const lower = intent.normalizedPrompt.toLowerCase();

  if (intent.normalizedPrompt.length > 180 || hasAny(lower, LARGE_TERMS) || intent.careerIntent) {
    return "large";
  }

  if (intent.normalizedPrompt.length < 55 && hasAny(lower, SMALL_TERMS)) {
    return "small";
  }

  return "medium";
}
