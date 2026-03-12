import type { IntentAnalysis, OrderingInference, OrderingMode } from "@/lib/types/course";

const MARKET_TERMS = [
  "senior",
  "sênior",
  "mercado",
  "trabalho",
  "vaga",
  "entrevista",
  "carreira",
  "salario",
  "salário",
  "freelancer"
];

const FOUNDATIONAL_TERMS = [
  "fundamentos",
  "teoria",
  "base",
  "entender",
  "conceitos",
  "iniciante",
  "do zero"
];

function scoreByTerms(text: string, terms: string[]): number {
  return terms.reduce((score, term) => (text.includes(term) ? score + 1 : score), 0);
}

export function inferOrderingMode(intent: IntentAnalysis, override?: OrderingMode): OrderingInference {
  if (override) {
    return {
      mode: override,
      confidence: 1,
      rationale: "Modo definido manualmente pelo usuario."
    };
  }

  const lower = intent.normalizedPrompt.toLowerCase();
  const marketScore = scoreByTerms(lower, MARKET_TERMS) + (intent.careerIntent ? 2 : 0);
  const foundationalScore = scoreByTerms(lower, FOUNDATIONAL_TERMS) + (intent.broadTopic ? 1 : 0);

  if (marketScore > foundationalScore) {
    return {
      mode: "market",
      confidence: Math.min(0.95, 0.55 + marketScore * 0.08),
      rationale: "Prompt com foco profissional e aplicacao de mercado."
    };
  }

  return {
    mode: "foundational",
    confidence: Math.min(0.95, 0.55 + foundationalScore * 0.08),
    rationale: "Prompt com foco em base conceitual e progressao pedagogica."
  };
}
