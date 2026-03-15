import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";

type ModelAuditInput = {
  traceId?: string;
  jobId?: string | null;
  stage: string;
  targetType?: string | null;
  targetId?: string | null;
  provider: string;
  model: string;
  endpoint: string;
  status: "succeeded" | "failed";
  latencyMs?: number;
  inputPayload: unknown;
  outputPayload?: unknown;
  errorMessage?: string | null;
};

const BASE64_KEY_RE = /(b64|base64)/i;
const BASE64_TEXT_RE = /^[A-Za-z0-9+/=\r\n\s]+$/;

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return JSON.stringify({ unserializable: true });
  }
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function looksLikeBase64(value: string): boolean {
  if (value.length < 256) return false;
  if (!BASE64_TEXT_RE.test(value)) return false;
  const compact = value.replace(/\s+/g, "");
  return compact.length >= 256 && compact.length % 4 === 0;
}

function sanitizePayload(value: unknown, parentKey?: string): unknown {
  if (typeof value === "string") {
    if ((parentKey && BASE64_KEY_RE.test(parentKey)) || looksLikeBase64(value)) {
      return `[BASE64_REDACTED length=${value.length}]`;
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayload(item));
  }

  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = sanitizePayload(item, key);
    }
    return result;
  }

  return value;
}

function buildPreview(value: unknown, maxLen = 800): string | null {
  const asJson = safeJson(value);
  if (!asJson || asJson === "null") return null;
  if (asJson.length <= maxLen) return asJson;
  return `${asJson.slice(0, maxLen)}...`;
}

export async function createModelAudit(input: ModelAuditInput): Promise<void> {
  const sanitizedInputPayload = sanitizePayload(input.inputPayload);
  const sanitizedOutputPayload =
    typeof input.outputPayload === "undefined" ? undefined : sanitizePayload(input.outputPayload);
  const inputJson = safeJson(sanitizedInputPayload);
  const outputJson = typeof sanitizedOutputPayload === "undefined" ? null : safeJson(sanitizedOutputPayload);
  const inputHash = sha256(inputJson);
  const outputHash = outputJson ? sha256(outputJson) : null;

  try {
    await prisma.generationAudit.create({
      data: {
        traceId: input.traceId,
        jobId: input.jobId ?? null,
        stage: input.stage,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        provider: input.provider,
        model: input.model,
        endpoint: input.endpoint,
        status: input.status,
        latencyMs: input.latencyMs,
        inputHash,
        outputHash,
        inputPreview: buildPreview(sanitizedInputPayload),
        outputPreview: buildPreview(sanitizedOutputPayload),
        errorMessage: input.errorMessage?.slice(0, 2000) ?? null,
        payload: {
          create: {
            inputPayload: (sanitizedInputPayload ?? {}) as Prisma.InputJsonValue,
            outputPayload:
              typeof sanitizedOutputPayload === "undefined"
                ? Prisma.JsonNull
                : (sanitizedOutputPayload as Prisma.InputJsonValue)
          }
        }
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[model-audit] failed to persist audit: ${message}`);
  }
}
