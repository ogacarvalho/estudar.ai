import { DEFAULT_IMAGE_GENERATION_CONFIG, resolveImageSizeFromDimensions } from "@/lib/ai/image-config";
import { logModelInputPayload } from "@/lib/ai/ai-logger";
import { createModelAudit } from "@/shared/infra/audit/model-audit";
import { logAiDebug } from "@/lib/ai/ai-logger";
import type {
  ImageGenerationInput,
  ImageGenerationOutput,
  ImageGenerationPort
} from "@/modules/learning/application/ports/image-generation.port";

type ImageApiResponse = {
  data?: Array<{
    b64_json?: string;
    url?: string;
  }>;
};
const OPENAI_IMAGES_API_URL = "https://api.openai.com/v1/images/generations";

function defaultMimeType(): string {
  return `image/${DEFAULT_IMAGE_GENERATION_CONFIG.outputFormat}`;
}

function resolveGenerationSize(input: { width: number; height: number }) {
  return resolveImageSizeFromDimensions({
    width: input.width,
    height: input.height,
    fallback: DEFAULT_IMAGE_GENERATION_CONFIG.size
  });
}

function parseImageApiResponse(rawOutput: string): ImageApiResponse {
  try {
    return JSON.parse(rawOutput) as ImageApiResponse;
  } catch {
    throw new Error("OpenAI image retornou JSON invalido.");
  }
}

function isTechnicalTheme(prompt: string): boolean {
  const normalized = prompt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const terms = [
    "motor",
    "engrenagem",
    "circuito",
    "eletronica",
    "componente",
    "mecanismo",
    "estrutura",
    "arquitetura",
    "sistema",
    "turbina",
    "sensor",
    "painel",
    "maquina",
    "dispositivo",
    "prototipo"
  ];

  return terms.some((term) => normalized.includes(term));
}

function buildImagePrompt(input: { prompt: string; kind: ImageGenerationInput["kind"] }): string {
  const base = input.prompt.trim();
  const technical = isTechnicalTheme(base);

  if (input.kind === "illustration") {
    return [
      "Goal: generate a detailed educational ILLUSTRATION.",
      `Subject: ${base}`,
      "Mandatory rules (no exceptions):",
      "- Do not add any text, words, or labels inside the image.",
      "- Prioritize high visual quality with rich relevant detail.",
      "- Emphasize materials, shapes, depth, and visual context.",
      ...(technical
        ? ["- Use close-up framing on the main technical elements."]
        : []),
      "- Do not include watermarks, signatures, or random artifacts."
    ].join("\n");
  }

  if (input.kind === "photo") {
    return [
      "Goal: generate a realistic and detailed PHOTO.",
      `Subject: ${base}`,
      "Mandatory rules (no exceptions):",
      "- Do not add any text, words, or labels inside the image.",
      "- Maintain high visual fidelity with rich detail.",
      "- Emphasize texture, depth, and natural lighting.",
      "- Keep composition clean and avoid generic-looking results.",
      ...(technical
        ? ["- Use close-up framing on the main technical object."]
        : []),
      "- Do not use cartoon or drawing styles."
    ].join("\n");
  }

    // return [
    //   "Goal: generate a realistic and detailed PHOTO.",
    //   `Subject: ${base}`,
    //   "Mandatory rules (no exceptions):",
    //   "- Do not add any text, words, or labels inside the image.",
    //   "- Maintain high visual fidelity with rich detail.",
    //   "- Emphasize texture, depth, and natural lighting.",
    //   "- Keep composition clean and avoid generic-looking results.",
    //   ...(technical
    //     ? ["- Use close-up framing on the main technical object."]
    //     : []),
    //   "- Do not use cartoon or drawing styles."
    // ].join("\n");

  return [
    "Goal: generate an educational image.",
    `Subject: ${base}`,
    "Mandatory rules (no exceptions):",
    "- Do not add any text, words, or labels inside the image.",
    "- Maintain good visual quality and clear composition."
  ].join("\n");
}

export class OpenAIImageProvider implements ImageGenerationPort {
  async generateImage(input: ImageGenerationInput): Promise<ImageGenerationOutput> {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY nao configurada no ambiente.");
    }

    const imagesPayload = {
      model: input.model,
      prompt: buildImagePrompt({ prompt: input.prompt, kind: input.kind }),
      quality: input.quality,
      size: resolveGenerationSize({ width: input.width, height: input.height }),
      output_format: DEFAULT_IMAGE_GENERATION_CONFIG.outputFormat,
      n: 1
    };

    logAiDebug("IMAGE_GENERATION.IMAGES_API.INPUT_PAYLOAD", {
      model: input.model,
      payload: imagesPayload
    });
    logModelInputPayload("OPENAI.IMAGES.GENERATIONS", {
      provider: "openai",
      model: input.model,
      endpoint: OPENAI_IMAGES_API_URL,
      payload: imagesPayload
    });
    const startedAt = Date.now();

    let response: Response;
    try {
      response = await fetch(OPENAI_IMAGES_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify(imagesPayload)
      });
    } catch (error) {
      await createModelAudit({
        stage: "openai.images",
        provider: "openai",
        model: input.model,
        endpoint: OPENAI_IMAGES_API_URL,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        inputPayload: imagesPayload,
        outputPayload: { networkError: true },
        errorMessage: error instanceof Error ? error.message : "Falha de rede ao chamar OpenAI Images."
      });
      throw error;
    }

    if (!response.ok) {
      const message = await response.text();
      await createModelAudit({
        stage: "openai.images",
        provider: "openai",
        model: input.model,
        endpoint: OPENAI_IMAGES_API_URL,
        status: "failed",
        latencyMs: Date.now() - startedAt,
        inputPayload: imagesPayload,
        outputPayload: { status: response.status, statusText: response.statusText, body: message },
        errorMessage: `OpenAI image error: ${message}`
      });
      logAiDebug("IMAGE_GENERATION.IMAGES_API.OUTPUT_TREATED_ERROR", {
        model: input.model,
        source: "images_api",
        status: response.status,
        statusText: response.statusText,
        errorPreview: message.slice(0, 400)
      });
      throw new Error(`OpenAI image error: ${message}`);
    }

    const rawOutput = await response.text();
    const payload = parseImageApiResponse(rawOutput);
    const first = payload.data?.[0];
    await createModelAudit({
      stage: "openai.images",
      provider: "openai",
      model: input.model,
      endpoint: OPENAI_IMAGES_API_URL,
      status: "succeeded",
      latencyMs: Date.now() - startedAt,
      inputPayload: imagesPayload,
      outputPayload: {
        hasData: Boolean(first),
        hasImageBase64: Boolean(first?.b64_json),
        hasUrl: Boolean(first?.url)
      }
    });
    logAiDebug("IMAGE_GENERATION.IMAGES_API.OUTPUT_TREATED", {
      model: input.model,
      source: "images_api",
      hasData: Boolean(first),
      hasImageBase64: Boolean(first?.b64_json),
      hasUrl: Boolean(first?.url)
    });
    if (!first) {
      throw new Error("OpenAI image retornou payload vazio.");
    }

    if (first.b64_json) {
      const bytes = Uint8Array.from(Buffer.from(first.b64_json, "base64"));
      logAiDebug("IMAGE_GENERATION.OUTPUT_TREATED_FINAL", {
        model: input.model,
        source: "images_api_base64",
        mimeType: defaultMimeType(),
        bytes: bytes.byteLength
      });
      return { bytes, mimeType: defaultMimeType() };
    }

    if (first.url) {
      const download = await fetch(first.url);
      if (!download.ok) {
        throw new Error("Falha ao baixar imagem gerada.");
      }
      const arrayBuffer = await download.arrayBuffer();
      const mimeType = download.headers.get("content-type") || defaultMimeType();
      logAiDebug("IMAGE_GENERATION.OUTPUT_TREATED_FINAL", {
        model: input.model,
        source: "images_api_url_download",
        mimeType,
        bytes: arrayBuffer.byteLength
      });
      return {
        bytes: new Uint8Array(arrayBuffer),
        mimeType
      };
    }

    throw new Error("OpenAI image nao retornou b64_json/url.");
  }
}
