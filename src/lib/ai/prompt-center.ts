import type { CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";

type CoursePlanPromptInput = {
  prompt: string;
  orderingMode: OrderingMode;
  scope: CourseScope;
  target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
};

type StepSubstepsPromptInput = {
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
};

type StructuredLessonPromptInput = {
  courseTitle: string;
  phaseTitle: string;
  stepTitle: string;
  lessonNodeTitle: string;
  lessonNodeObjective: string;
  expectedConcepts: string[];
  lessonDepth: LessonDepth;
};

export function buildCoursePlanPrompt(input: CoursePlanPromptInput): string {
  return `
Voce e um planejador de cursos. Retorne apenas JSON valido no formato:
{
  "title": "string",
  "summary": "string",
  "orderingMode": "foundational|market",
  "scope": "small|medium|large",
  "phases": [{
    "title": "string",
    "description": "string",
    "objective": "string",
    "order": 1,
    "estimatedDepth": "light|normal|deep",
    "steps": [{
      "title": "string",
      "description": "string",
      "objective": "string",
      "order": 1
    }]
  }]
}

Regras:
- Scope: ${input.scope}
- Fases entre ${input.target.minPhases} e ${input.target.maxPhases}
- Etapas por fase entre ${input.target.minSteps} e ${input.target.maxSteps}
- Nao gerar substeps nesta etapa
- Nao repetir fase ou etapa
- orderingMode=foundational => progressao pedagogica clara
- orderingMode=market => relevancia de mercado

Prompt: ${input.prompt}
orderingMode: ${input.orderingMode}
`;
}

export function buildStepSubstepsPrompt(input: StepSubstepsPromptInput): string {
  return `
Gere subetapas para uma unica etapa de curso. Retorne apenas JSON valido no formato:
{
  "substeps": [{
    "title": "string",
    "objective": "string",
    "depth": "light|normal|deep",
    "expectedConcepts": ["string"]
  }]
}

Regras:
- Gerar entre 3 e 6 substeps
- Substeps progressivos
- Cada substep deve focar em um conceito central
- Nao repetir substeps
- Preencher expectedConcepts sempre que possivel

Contexto:
Curso: ${input.courseTitle}
Resumo: ${input.courseSummary}
Modo: ${input.orderingMode}
Scope: ${input.scope}
Fase: ${input.phaseTitle}
Descricao da fase: ${input.phaseDescription}
Objetivo da fase: ${input.phaseObjective}
Etapa: ${input.stepTitle}
Descricao da etapa: ${input.stepDescription}
Objetivo da etapa: ${input.stepObjective}
`;
}

export function buildStructuredLessonPrompt(input: StructuredLessonPromptInput): string {
  return `
Gere conteudo de aprendizagem para uma unica subetapa de um curso.
Retorne apenas JSON valido.
Formato obrigatorio:
{
  "title": "string",
  "objective": "string",
  "blocks": [
    {
      "type": "text|list|example|practice|tip|warning",
      "title": "string opcional",
      "content": "string (text/example/tip/warning)",
      "items": ["string"] (list),
      "instruction": "string" (practice),
      "code": "string opcional" (example)
    }
  ]
}

Tipos permitidos:
- text
- list
- example
- practice
- tip
- warning

Regras:
- minimo 3 blocos
- maximo 10 blocos
- pelo menos um bloco text
- pelo menos um bloco aplicavel (example/practice/tip/warning)
- explique conceitos com clareza e profundidade
- sempre entregar conteudo rico em detalhes e completo
- use exemplos quando fizer sentido
- evite definicoes genericas de livro
- prefira aplicacoes praticas

Contexto:
Curso: ${input.courseTitle}
Fase: ${input.phaseTitle}
Etapa: ${input.stepTitle}
Subetapa: ${input.lessonNodeTitle}
Objetivo: ${input.lessonNodeObjective}
Conceitos esperados: ${input.expectedConcepts.join(", ") || "nao informado"}
Profundidade: ${input.lessonDepth}
`;
}
