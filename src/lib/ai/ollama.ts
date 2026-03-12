import type { AIProvider } from "@/lib/ai/provider";
import type { CoursePlan, CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

const BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

async function callOllama(prompt: string, model: string): Promise<string> {
  const response = await fetch(`${BASE_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, stream: false })
  });

  if (!response.ok) {
    const msg = await response.text();
    throw new Error(`Ollama error: ${msg}`);
  }

  const data = (await response.json()) as { response?: string };
  if (!data.response) {
    throw new Error("Ollama retornou resposta vazia.");
  }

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
    const raw = await callOllama(
      `
Gere um plano de curso em JSON valido.
Formato:
{
  "title":"string",
  "summary":"string",
  "orderingMode":"foundational|market",
  "scope":"small|medium|large",
  "phases":[{
    "title":"string",
    "description":"string",
    "objective":"string",
    "order":1,
    "estimatedDepth":"light|normal|deep",
    "steps":[{"title":"string","description":"string","objective":"string","order":1}]
  }]
}

Regras:
- Scope=${input.scope}
- Fases entre ${input.target.minPhases} e ${input.target.maxPhases}
- Etapas por fase entre ${input.target.minSteps} e ${input.target.maxSteps}
- Nao gerar substeps nesta etapa
- Sem duplicacoes
- foundational: progressao pedagogica
- market: aplicacao profissional cedo

Prompt: ${input.prompt}
orderingMode: ${input.orderingMode}
`,
      this.model
    );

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
    const prompt = `
Gere subetapas para uma unica etapa e retorne apenas JSON valido:
{
  "substeps":[{"title":"string","objective":"string","depth":"light|normal|deep","expectedConcepts":["string"]}]
}

Regras:
- entre 3 e 6 substeps
- progressivas
- um conceito central por substep
- sem duplicacoes

Contexto:
Curso=${input.courseTitle}
Resumo=${input.courseSummary}
Modo=${input.orderingMode}
Scope=${input.scope}
Fase=${input.phaseTitle}
Objetivo da fase=${input.phaseObjective}
Etapa=${input.stepTitle}
Descricao da etapa=${input.stepDescription}
Objetivo da etapa=${input.stepObjective}
`;

    console.log(`[${this.model}][STEP_SUBSTEPS][INPUT_PROMPT]`);
    console.log(prompt);

    const raw = await callOllama(prompt, this.model);

    console.log(`[${this.model}][STEP_SUBSTEPS][OUTPUT_RAW]`);
    console.log(raw);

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
  }): Promise<{ lesson: LessonContent; raw?: string }> {
    const prompt = `
Gere conteudo de aprendizagem para uma unica subetapa e retorne apenas JSON valido:
{
  "title":"string",
  "objective":"string",
  "blocks":[
    {"type":"text","title":"string opcional","content":"string"},
    {"type":"list","title":"string opcional","items":["string"]},
    {"type":"example","title":"string opcional","content":"string","code":"string opcional"},
    {"type":"practice","title":"string opcional","instruction":"string"},
    {"type":"tip","title":"string opcional","content":"string"},
    {"type":"warning","title":"string opcional","content":"string"}
  ]
}

Tipos permitidos: text, list, example, practice, tip, warning
Regras:
- minimo 3 blocos
- maximo 10 blocos
- pelo menos um text
- pelo menos um bloco aplicavel (example/practice/tip/warning)
- clareza + profundidade
- sempre entregar conteudo rico em detalhes e completo
- exemplos praticos quando fizer sentido

Contexto:
Curso=${input.courseTitle}
Fase=${input.phaseTitle}
Etapa=${input.stepTitle}
Subetapa=${input.lessonNodeTitle}
Objetivo da subetapa=${input.lessonNodeObjective}
Conceitos esperados=${input.expectedConcepts.join(", ") || "nao informado"}
Profundidade=${input.lessonDepth}
`;

    console.log(`[${this.model}][STEP_CONTENT][INPUT_PROMPT]`);
    console.log(prompt);

    const raw = await callOllama(prompt, this.model);

    console.log(`[${this.model}][STEP_CONTENT][OUTPUT_RAW]`);
    console.log(raw);

    const lesson = extractJson<LessonContent>(raw);
    return { lesson, raw };
  }
}
