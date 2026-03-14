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
