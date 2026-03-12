import type { IntentAnalysis } from "@/lib/types/course";

const CAREER_TERMS = ["carreira", "senior", "sênior", "vaga", "salario", "salário", "emprego"];
const INTERVIEW_TERMS = ["entrevista", "interview", "processo seletivo", "processo seletivo"];
const BROAD_TERMS = ["completo", "do zero", "dominar", "fluente", "senior", "sênior"];

function hasAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

export function inferIntent(prompt: string): IntentAnalysis {
  const normalizedPrompt = prompt.trim().replace(/\s+/g, " ");
  const lower = normalizedPrompt.toLowerCase();

  return {
    normalizedPrompt,
    goals: normalizedPrompt
      .split(/[.!?]/)
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .slice(0, 3),
    careerIntent: hasAny(lower, CAREER_TERMS),
    interviewIntent: hasAny(lower, INTERVIEW_TERMS),
    broadTopic: hasAny(lower, BROAD_TERMS) || normalizedPrompt.length > 120
  };
}
