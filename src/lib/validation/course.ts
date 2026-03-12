import type {
  AIProviderName,
  AISelection,
  CourseScope,
  GenerateCourseInput,
  OrderingMode
} from "@/lib/types/course";
import type { LessonContent } from "@/lib/types/lesson";

function isOrderingMode(value: string): value is OrderingMode {
  return value === "foundational" || value === "market";
}

function isAIProvider(value: string): value is AIProviderName {
  return value === "openai" || value === "ollama" || value === "mock";
}

function isCourseScope(value: string): value is CourseScope {
  return value === "small" || value === "medium" || value === "large";
}

export function parseAISelection(raw: unknown): AISelection | undefined {
  if (raw === null || raw === undefined) {
    return undefined;
  }

  const payload = raw as Record<string, unknown>;
  const provider = payload.provider ? String(payload.provider).trim() : undefined;
  const model = payload.model ? String(payload.model).trim() : undefined;

  if (provider && !isAIProvider(provider)) {
    throw new Error("ai.provider deve ser 'openai', 'ollama' ou 'mock'.");
  }

  if (model && model.length < 2) {
    throw new Error("ai.model invalido.");
  }

  const safeProvider = provider ? (provider as AIProviderName) : undefined;
  return { provider: safeProvider, model };
}

export function parseGenerateCourseInput(body: unknown): GenerateCourseInput {
  const payload = body as Record<string, unknown>;
  const prompt = String(payload?.prompt ?? "").trim();
  const orderingModeRaw = payload?.orderingMode;
  const scopeRaw = String(payload?.scope ?? "").trim();
  const ai = parseAISelection(payload?.ai);

  if (!prompt || prompt.length < 4) {
    throw new Error("Prompt deve ter ao menos 4 caracteres.");
  }

  if (!isCourseScope(scopeRaw)) {
    throw new Error("scope deve ser 'small', 'medium' ou 'large'.");
  }

  let orderingMode: OrderingMode | undefined;
  if (orderingModeRaw !== undefined && orderingModeRaw !== null && String(orderingModeRaw).trim() !== "") {
    const parsed = String(orderingModeRaw).trim();
    if (!isOrderingMode(parsed)) {
      throw new Error("orderingMode deve ser 'foundational' ou 'market'.");
    }
    orderingMode = parsed;
  }

  return { prompt, orderingMode, scope: scopeRaw, ai };
}

export function validateLesson(lesson: LessonContent): LessonContent {
  if (!lesson.title?.trim()) throw new Error("Aula invalida: title ausente.");
  if (!lesson.objective?.trim()) throw new Error("Aula invalida: objective ausente.");
  if (!Array.isArray(lesson.blocks)) {
    throw new Error("Aula invalida: blocks deve ser um array.");
  }
  if (lesson.blocks.length < 3) {
    throw new Error("Aula invalida: minimo de 3 blocos.");
  }
  if (lesson.blocks.length > 10) {
    throw new Error("Aula invalida: maximo de 7 blocos.");
  }

  const allowedTypes = new Set(["text", "list", "example", "practice", "tip", "warning"]);
  let hasText = false;
  let hasApplicable = false;

  lesson.blocks.forEach((block, index) => {
    if (!block || typeof block !== "object") {
      throw new Error(`Aula invalida: bloco ${index + 1} invalido.`);
    }

    if (!allowedTypes.has(block.type)) {
      throw new Error(`Aula invalida: bloco ${index + 1} com type invalido.`);
    }

    if (block.type === "text") {
      if (!(block as { content?: string }).content?.trim()) {
        throw new Error(`Aula invalida: bloco text ${index + 1} sem content.`);
      }
      hasText = true;
      return;
    }

    if (block.type === "list") {
      const items = (block as { items?: string[] }).items;
      if (!Array.isArray(items) || items.length === 0 || items.some((item) => !String(item).trim())) {
        throw new Error(`Aula invalida: bloco list ${index + 1} sem items validos.`);
      }
      return;
    }

    if (block.type === "example") {
      if (!(block as { content?: string }).content?.trim()) {
        throw new Error(`Aula invalida: bloco example ${index + 1} sem content.`);
      }
      hasApplicable = true;
      return;
    }

    if (block.type === "practice") {
      if (!(block as { instruction?: string }).instruction?.trim()) {
        throw new Error(`Aula invalida: bloco practice ${index + 1} sem instruction.`);
      }
      hasApplicable = true;
      return;
    }

    if (block.type === "tip" || block.type === "warning") {
      if (!(block as { content?: string }).content?.trim()) {
        throw new Error(`Aula invalida: bloco ${block.type} ${index + 1} sem content.`);
      }
      hasApplicable = true;
    }
  });

  if (!hasText) {
    throw new Error("Aula invalida: precisa de ao menos um bloco text.");
  }
  if (!hasApplicable) {
    throw new Error("Aula invalida: precisa de ao menos um bloco aplicavel.");
  }

  return lesson;
}
