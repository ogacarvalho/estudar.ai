import type { GenerationStage } from "@prisma/client";
import { validationError } from "@/shared/kernel/http-error-mapper";

const ALLOWED_STAGES: GenerationStage[] = ["outline", "substeps", "lesson_content", "tts", "cover"];

function asTrimmedString(value: unknown): string {
  return String(value ?? "").trim();
}

function parseStage(value: unknown): GenerationStage {
  const stage = asTrimmedString(value) as GenerationStage;
  if (!ALLOWED_STAGES.includes(stage)) {
    throw validationError("stage invalido.");
  }
  return stage;
}

function parseOptionalInt(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw validationError("campo numerico invalido.");
  }
  return parsed;
}

function parseOptionalDate(value: unknown): Date | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) {
    throw validationError("availableAt invalido.");
  }
  return parsed;
}

export function parseCreateGenerationJobInput(body: unknown): {
  targetType: string;
  targetId: string;
  stage: GenerationStage;
  provider?: string;
  model?: string;
  maxAttempts: number;
  idempotencyKey?: string;
  priority: number;
  availableAt?: Date;
} {
  if (!body || typeof body !== "object") {
    throw validationError("payload invalido.");
  }

  const payload = body as Record<string, unknown>;
  const targetType = asTrimmedString(payload.targetType);
  const targetId = asTrimmedString(payload.targetId);

  if (!targetType) throw validationError("targetType obrigatorio.");
  if (!targetId) throw validationError("targetId obrigatorio.");

  const stage = parseStage(payload.stage);
  const provider = asTrimmedString(payload.provider) || undefined;
  const model = asTrimmedString(payload.model) || undefined;
  const idempotencyKey = asTrimmedString(payload.idempotencyKey) || undefined;

  const maxAttempts = parseOptionalInt(payload.maxAttempts, 5);
  if (maxAttempts < 1 || maxAttempts > 20) {
    throw validationError("maxAttempts deve estar entre 1 e 20.");
  }

  const priority = parseOptionalInt(payload.priority, 0);
  if (priority < -10 || priority > 10) {
    throw validationError("priority deve estar entre -10 e 10.");
  }

  const availableAt = parseOptionalDate(payload.availableAt);

  return {
    targetType,
    targetId,
    stage,
    provider,
    model,
    maxAttempts,
    idempotencyKey,
    priority,
    availableAt
  };
}
