import type { AIProvider } from "@/lib/ai/provider";
import type { CoursePlan, CourseScope, OrderingMode, LessonDepth } from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

function extractOutputText(data: OpenAIResponse): string {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const chunks =
    data.output
      ?.flatMap((item) => item.content ?? [])
      .filter((part) => part.type === "output_text" && typeof part.text === "string")
      .map((part) => part.text!.trim())
      .filter(Boolean) ?? [];

  return chunks.join("\n").trim();
}

async function callOpenAI(prompt: string, model: string): Promise<string> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY nao configurada no ambiente.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model,
      input: prompt,
      text: { format: { type: "text" } }
    })
  });

  if (!response.ok) {
    const msg = await response.text();
    throw new Error(`OpenAI error: ${msg}`);
  }

  const data = (await response.json()) as OpenAIResponse;
  const text = extractOutputText(data);

  if (!text) {
    throw new Error("OpenAI retornou resposta vazia.");
  }

  return text;
}

function extractJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");

  if (start < 0 || end < 0) {
    throw new Error("Nao foi possivel extrair JSON da resposta da OpenAI.");
  }

  return JSON.parse(trimmed.slice(start, end + 1)) as T;
}

export class OpenAIProvider implements AIProvider {
  constructor(private readonly model: string) {}

  async generateCoursePlan(input: {
    prompt: string;
    orderingMode: OrderingMode;
    scope: CourseScope;
    target: { minPhases: number; maxPhases: number; minSteps: number; maxSteps: number };
  }): Promise<CoursePlan> {
    const prompt = `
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
- orderingMode=market => aplicacao profissional cedo

Prompt: ${input.prompt}
orderingMode: ${input.orderingMode}
`;

    if (this.model.startsWith("gpt-5")) {
      console.log(`[${this.model}][ROADMAP][INPUT_PROMPT]`);
      console.log(prompt);
    }

    const raw = await callOpenAI(prompt, this.model);

    if (this.model.startsWith("gpt-5")) {
      console.log(`[${this.model}][ROADMAP][OUTPUT_RAW]`);
      console.log(raw);
    }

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

    if (this.model.startsWith("gpt-5")) {
      console.log(`[${this.model}][ROADMAP_SUBSTEPS][INPUT_PROMPT]`);
      console.log(prompt);
    }

    const raw = await callOpenAI(prompt, this.model);

    if (this.model.startsWith("gpt-5")) {
      console.log(`[${this.model}][ROADMAP_SUBSTEPS][OUTPUT_RAW]`);
      console.log(raw);
    }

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
    const prompt = `
Gere uma aula completa em JSON valido. Retorne apenas JSON no formato:
{
  "title":"string",
  "objective":"string",
  "introduction":"string",
  "sections":[{
    "id":"string",
    "title":"string",
    "explanation":"string",
    "bullets":["string"],
    "example":{"title":"string","code":"string opcional","text":"string opcional"},
    "exercise":{"question":"string","expectedOutcome":"string opcional"}
  }],
  "summary":"string",
  "checklist":["string"]
}

Contrato de qualidade:
- Nao seja superficial.
- Explique conceitos e aplicacao com densidade.
- Minimo de 3 secoes (4 se lessonDepth=deep).
- Inclua exemplos e exercicios praticos.
- Checklist final com no minimo 4 itens.

Contexto acumulado:
Curso: ${input.courseTitle}
Resumo: ${input.courseSummary}
Modo: ${input.orderingMode}
Scope: ${input.scope}
Fase atual: ${input.phaseTitle}
Descricao da fase: ${input.phaseDescription}
Objetivo da fase: ${input.phaseObjective}
Fase anterior: ${input.previousPhaseTitle || "nenhuma"}
Proxima fase: ${input.nextPhaseTitle || "nenhuma"}
Etapa: ${input.stepTitle}
Descricao da etapa: ${input.stepDescription}
Objetivo da etapa: ${input.stepObjective}
Subetapa atual: ${input.lessonNodeTitle}
Objetivo da subetapa: ${input.lessonNodeObjective}
Conceitos esperados: ${input.expectedConcepts.join(", ") || "nao informado"}
Profundidade esperada: ${input.lessonDepth}
`;

    console.log(`[${this.model}][STEP_CONTENT][INPUT_PROMPT]`);
    console.log(prompt);

    const raw = await callOpenAI(prompt, this.model);

    console.log(`[${this.model}][STEP_CONTENT][OUTPUT_RAW]`);
    console.log(raw);

    const lesson = extractJson<LessonContent>(raw);
    return { lesson, raw };
  }
}
