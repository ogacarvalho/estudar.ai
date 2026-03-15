import { NextResponse } from "next/server";
import { logModelInputPayload } from "@/lib/ai/ai-logger";
import { createModelAudit } from "@/shared/infra/audit/model-audit";

type TtsRequestBody = {
  text?: string;
  input?: string;
  voice?: string;
  speed?: number;
  model?: string;
};

const DEFAULT_KOKORO_ENDPOINT = process.env.KOKORO_TTS_ENDPOINT || "http://127.0.0.1:8880/v1/audio/speech";
const DEFAULT_VOICE = process.env.KOKORO_TTS_VOICE || "pf_dora";
const DEFAULT_SPEED = Number(process.env.KOKORO_TTS_SPEED || "0.8");

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TtsRequestBody;
    const text = (body.text || body.input || "").trim();

    if (!text) {
      return NextResponse.json({ error: "Texto vazio para TTS." }, { status: 400 });
    }

    const payload = {
      model: body.model || "kokoro",
      input: text,
      voice: body.voice || DEFAULT_VOICE,
      speed: Number.isFinite(body.speed) ? body.speed : DEFAULT_SPEED
    };
    logModelInputPayload("KOKORO.TTS.API", {
      provider: "kokoro",
      model: payload.model,
      endpoint: DEFAULT_KOKORO_ENDPOINT,
      payload
    });
    const startedAt = Date.now();

    const upstream = await fetch(DEFAULT_KOKORO_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store"
    });

    if (!upstream.ok) {
      const errorText = await upstream.text();
      await createModelAudit({
        stage: "tts.api",
        provider: "kokoro",
        model: payload.model,
        endpoint: DEFAULT_KOKORO_ENDPOINT,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        inputPayload: payload,
        outputPayload: { status: upstream.status, statusText: upstream.statusText, body: errorText },
        errorMessage: `Falha no provider TTS: ${errorText || upstream.statusText}`
      });
      return NextResponse.json(
        { error: `Falha no provider TTS: ${errorText || upstream.statusText}` },
        { status: upstream.status }
      );
    }

    const arrayBuffer = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") || "audio/mpeg";
    await createModelAudit({
      stage: "tts.api",
      provider: "kokoro",
      model: payload.model,
      endpoint: DEFAULT_KOKORO_ENDPOINT,
      status: "succeeded",
      latencyMs: Date.now() - startedAt,
      inputPayload: payload,
      outputPayload: { contentType, sizeBytes: arrayBuffer.byteLength }
    });

    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado no TTS.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
