type KokoroSynthesisInput = {
  text: string;
  signal?: AbortSignal;
  endpoint?: string;
  voice?: string;
  speed?: number;
  timeoutMs?: number;
};

const DEFAULT_ENDPOINT =
  process.env.NEXT_PUBLIC_KOKORO_TTS_ENDPOINT || "http://127.0.0.1:8880/v1/audio/speech";
const DEFAULT_VOICE = process.env.NEXT_PUBLIC_KOKORO_TTS_VOICE || "pf_dora";
const DEFAULT_SPEED = Number(process.env.NEXT_PUBLIC_KOKORO_TTS_SPEED || "0.8");

export async function synthesizeKokoroSpeech(input: KokoroSynthesisInput): Promise<string> {
  const timeoutMs = input.timeoutMs ?? 180000;
  const controller = new AbortController();
  let timedOut = false;
  let parentAbortHandler: (() => void) | null = null;

  if (input.signal) {
    if (input.signal.aborted) {
      controller.abort();
    } else {
      parentAbortHandler = () => controller.abort();
      input.signal.addEventListener("abort", parentAbortHandler);
    }
  }

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    console.log(input.text)
    response = await fetch(input.endpoint || DEFAULT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "kokoro",
        input: input.text,
        voice: input.voice || DEFAULT_VOICE,
        speed: input.speed ?? DEFAULT_SPEED
      }),
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError" && timedOut) {
      throw new Error("Tempo limite ao gerar audio.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    if (input.signal && parentAbortHandler) {
      input.signal.removeEventListener("abort", parentAbortHandler);
    }
  }

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Falha ao sintetizar audio: ${message}`);
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error("Audio TTS vazio.");
  }

  return URL.createObjectURL(blob);
}
