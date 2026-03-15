function isEnabled(): boolean {
  return process.env.AI_DEBUG_LOGS === "1";
}

export function logAiDebug(event: string, payload?: unknown): void {
  if (!isEnabled()) return;

  console.log(`[AI_DEBUG][${event}]`);
  if (typeof payload === "undefined") return;

  if (typeof payload === "string") {
    console.log(payload);
    return;
  }

  console.log(JSON.stringify(payload, null, 2));
}

type ModelInputPayload = {
  provider: string;
  model: string;
  endpoint: string;
  payload: unknown;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractTextPayload(payload: unknown): { field: string; text: string } | null {
  if (!isObject(payload)) return null;

  const input = payload.input;
  if (typeof input === "string" && input.trim()) {
    return { field: "input", text: input };
  }

  const prompt = payload.prompt;
  if (typeof prompt === "string" && prompt.trim()) {
    return { field: "prompt", text: prompt };
  }

  return null;
}

function sanitizePayloadForDisplay(payload: unknown, textField?: string): unknown {
  if (!isObject(payload) || !textField) return payload;
  return {
    ...payload,
    [textField]: `[ver bloco ${textField.toUpperCase()} abaixo]`
  };
}

export function logModelInputPayload(event: string, input: ModelInputPayload): void {
  const textPayload = extractTextPayload(input.payload);
  const payloadForDisplay = sanitizePayloadForDisplay(input.payload, textPayload?.field);
  const now = new Date().toISOString();

  console.log("\n============================================================");
  console.log(`[MODEL_INPUT_PAYLOAD] ${event}`);
  console.log(`timestamp: ${now}`);
  console.log(`provider : ${input.provider}`);
  console.log(`model    : ${input.model}`);
  console.log(`endpoint : ${input.endpoint}`);
  console.log("payload  :");
  console.log(JSON.stringify(payloadForDisplay, null, 2));

  if (textPayload) {
    console.log(`\n${textPayload.field.toUpperCase()} (${textPayload.text.length} chars):`);
    console.log(textPayload.text);
  }

  console.log("============================================================");
}
