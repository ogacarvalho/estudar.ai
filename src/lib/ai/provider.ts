import { resolveAISelection } from "@/lib/ai/config";
import type {
  CoursePlan,
  CourseScope,
  OrderingMode,
  AISelection,
  LessonDepth
} from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

export interface AIProvider {
  generateCoursePlan(input: {
    prompt: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
  }): Promise<CoursePlan>;

  generateStepSubsteps(input: {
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
  >;

  generateStructuredLesson(input: {
    courseTitle: string;
    courseSummary: string;
    orderingMode: string;
    scope: string;
    phaseTitle: string;
    phaseDescription: string;
    phaseObjective: string;
    previousPhaseTitle: string | null;
    nextPhaseTitle: string | null;
    stepTitle: string;
    stepDescription: string;
    stepObjective: string;
    lessonNodeTitle: string;
    lessonNodeObjective: string;
    expectedConcepts: string[];
    lessonDepth: LessonDepth;
  }): Promise<{ lesson: LessonContent; raw?: string }>;
}

function sanitizeTitle(prompt: string): string {
  const normalized = prompt.trim().replace(/[.!?]$/, "");
  if (normalized.length < 10) {
    return `Curso de ${normalized}`;
  }
  return normalized[0].toUpperCase() + normalized.slice(1);
}

function scopeSizes(scope: CourseScope): { phases: number; steps: number } {
  if (scope === "small") return { phases: 4, steps: 2 };
  if (scope === "large") return { phases: 9, steps: 4 };
  return { phases: 6, steps: 3 };
}

function depthByPosition(index: number, total: number): LessonDepth {
  if (index <= 1) return "light";
  if (index >= total - 2) return "deep";
  return "normal";
}

function mockPlan(prompt: string, orderingMode: OrderingMode, scope: CourseScope): CoursePlan {
  const title = sanitizeTitle(prompt);
  const size = scopeSizes(scope);

  const phasePrefix = orderingMode === "market" ? "Aplicacao" : "Fundacao";

  return {
    title,
    summary: `Plano dinamico para ${prompt}, com foco ${orderingMode === "market" ? "profissional" : "pedagogico"}.`,
    orderingMode,
    scope,
    phases: Array.from({ length: size.phases }).map((_, phaseIndex) => ({
      title: `Fase ${phaseIndex + 1}: ${phasePrefix} ${phaseIndex + 1}`,
      description:
        orderingMode === "market"
          ? "Desenvolver resultados praticos com progressao profissional."
          : "Consolidar fundamentos e evoluir com progressao didatica.",
      objective:
        orderingMode === "market"
          ? "Aplicar o conhecimento em cenarios proximos ao mercado."
          : "Construir base consistente para avancar com seguranca.",
      order: phaseIndex + 1,
      estimatedDepth: depthByPosition(phaseIndex, size.phases),
      steps: Array.from({ length: size.steps }).map((__, stepIndex) => ({
        title: `Etapa ${phaseIndex + 1}.${stepIndex + 1}`,
        description:
          orderingMode === "market"
            ? "Pratica guiada orientada a resultados concretos."
            : "Aprendizado incremental com reforco conceitual.",
        objective:
          orderingMode === "market"
            ? "Produzir uma entrega aplicavel ao contexto profissional."
            : "Compreender e aplicar o conceito central da etapa.",
        order: stepIndex + 1,
        substeps: []
      }))
    }))
  };
}

function mockSubsteps(stepTitle: string): Array<{
  title: string;
  objective: string;
  depth: LessonDepth;
  expectedConcepts: string[];
}> {
  return [
    {
      title: `${stepTitle} - Fundamentos`,
      objective: "Compreender o conceito base da etapa.",
      depth: "light",
      expectedConcepts: ["fundamentos"]
    },
    {
      title: `${stepTitle} - Componentes`,
      objective: "Entender os componentes centrais da etapa.",
      depth: "normal",
      expectedConcepts: ["componentes centrais"]
    },
    {
      title: `${stepTitle} - Aplicacao guiada`,
      objective: "Aplicar o conceito em um caso controlado.",
      depth: "normal",
      expectedConcepts: ["aplicacao pratica"]
    },
    {
      title: `${stepTitle} - Consolidacao`,
      objective: "Consolidar o aprendizado com validacao final.",
      depth: "deep",
      expectedConcepts: ["consolidacao"]
    }
  ];
}

function mockLesson(input: {
  lessonNodeTitle: string;
  lessonNodeObjective: string;
  expectedConcepts: string[];
  lessonDepth: LessonDepth;
}): LessonContent {
  const sectionsCount = input.lessonDepth === "deep" ? 4 : input.lessonDepth === "normal" ? 3 : 2;
  const concepts = input.expectedConcepts.length ? input.expectedConcepts.join(", ") : "conceito central";

  return {
    title: input.lessonNodeTitle,
    objective: input.lessonNodeObjective,
    introduction:
      "Nesta aula voce vai conectar conceito, aplicacao pratica e verificacao objetiva para consolidar o aprendizado.",
    sections: Array.from({ length: sectionsCount }).map((_, i) => ({
      id: `section-${i + 1}`,
      title: `Secao ${i + 1}`,
      explanation:
        "Explicacao orientada a entendimento real do tema, com foco em decisao tecnica e aplicacao pratica.",
      bullets: [
        `Identifique o conceito central da secao (${concepts}).`,
        "Relacione com o objetivo da etapa.",
        "Aplique em um mini-cenario concreto."
      ],
      example: {
        title: "Exemplo aplicado",
        text: "Exemplo contextual para transformar teoria em decisao pratica."
      },
      exercise: {
        question: "Qual decisao voce tomaria neste cenario e por que?",
        expectedOutcome: "Resposta objetiva justificando escolhas tecnicas."
      }
    })),
    summary:
      "Voce revisou os fundamentos da etapa, viu aplicacao pratica e tem um caminho claro para consolidar o tema.",
    checklist: [
      "Consigo explicar o conceito com minhas palavras.",
      "Consigo aplicar em um caso simples.",
      "Sei quais pontos revisar para aprofundar."
    ]
  };
}

class MockAIProvider implements AIProvider {
  async generateCoursePlan(input: {
    prompt: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
  }): Promise<CoursePlan> {
    return mockPlan(input.prompt, input.orderingMode, input.scope);
  }

  async generateStructuredLesson(input: {
    courseTitle: string;
    courseSummary: string;
    orderingMode: string;
    scope: string;
    phaseTitle: string;
    phaseDescription: string;
    phaseObjective: string;
    previousPhaseTitle: string | null;
    nextPhaseTitle: string | null;
    stepTitle: string;
    stepDescription: string;
    stepObjective: string;
    lessonNodeTitle: string;
    lessonNodeObjective: string;
    expectedConcepts: string[];
    lessonDepth: LessonDepth;
  }): Promise<{ lesson: LessonContent; raw?: string }> {
    const lesson = mockLesson(input);
    return { lesson, raw: JSON.stringify(lesson, null, 2) };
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
    return mockSubsteps(input.stepTitle);
  }
}

const cache = new Map<string, AIProvider>();

export async function getAIProvider(selection?: AISelection): Promise<AIProvider> {
  const resolved = resolveAISelection(selection);
  const key = `${resolved.provider}:${resolved.model}`;

  if (cache.has(key)) {
    return cache.get(key)!;
  }

  if (resolved.provider === "openai") {
    const { OpenAIProvider } = await import("@/lib/ai/openai");
    const provider = new OpenAIProvider(resolved.model);
    cache.set(key, provider);
    return provider;
  }

  if (resolved.provider === "ollama") {
    const { OllamaProvider } = await import("@/lib/ai/ollama");
    const provider = new OllamaProvider(resolved.model);
    cache.set(key, provider);
    return provider;
  }

  const provider = new MockAIProvider();
  cache.set(key, provider);
  return provider;
}
