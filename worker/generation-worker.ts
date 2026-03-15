import { prisma } from "../src/shared/infra/prisma/client";
import { Prisma } from "@prisma/client";
import type { GenerationJobStatus, GenerationStage } from "@prisma/client";
import { createHash } from "node:crypto";
import { GenerateSubstepsUseCase } from "../src/modules/learning/application/use-cases/generate-substeps.use-case";
import { GenerateLessonContentUseCase } from "../src/modules/learning/application/use-cases/generate-lesson-content.use-case";
import { GenerateLessonAssetsUseCase } from "../src/modules/learning/application/use-cases/generate-lesson-assets.use-case";
import { PrismaLearningRepository } from "../src/modules/learning/infrastructure/persistence/prisma-learning.repository";
import { PrismaLessonAssetRepository } from "../src/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository";
import { OpenAIImageProvider } from "../src/modules/learning/infrastructure/providers/openai-image.provider";
import { createAssetStorage } from "../src/modules/learning/infrastructure/storage/create-asset-storage";
import { resolveAssetStorageProvider } from "../src/modules/learning/infrastructure/storage/storage-provider";
import type { AISelection, AIProviderName } from "../src/lib/types/course";
import { buildCoursePlan } from "../src/lib/course-generation/build-course-plan";
import { expandPhases } from "../src/lib/course-generation/expand-phases";
import { expandSteps } from "../src/lib/course-generation/expand-steps";
import { validateCoursePlan } from "../src/lib/course-generation/validate-course-plan";
import type { CourseScope } from "../src/lib/types/course";
import { resolveCoursePlanModel } from "../src/lib/ai/model-routing";
import { logModelInputPayload } from "../src/lib/ai/ai-logger";
import { createModelAudit } from "../src/shared/infra/audit/model-audit";

const KOKORO_TTS_ENDPOINT = process.env.KOKORO_TTS_ENDPOINT || "http://127.0.0.1:8880/v1/audio/speech";
const KOKORO_TTS_VOICE = process.env.KOKORO_TTS_VOICE || "pf_dora";
const KOKORO_TTS_SPEED = Number(process.env.KOKORO_TTS_SPEED || "0.8");

type GenerationJobRow = {
  id: string;
  targetType: string;
  targetId: string;
  stage: GenerationStage;
  provider: string | null;
  model: string | null;
  attempts: number;
  maxAttempts: number;
};

const POLL_INTERVAL_MS = Number(process.env.GENERATION_WORKER_POLL_MS || "1500");
const LOCK_TIMEOUT_MS = Number(process.env.GENERATION_WORKER_LOCK_TIMEOUT_MS || "600000");
const WORKER_ID = process.env.WORKER_ID || `worker-${process.pid}`;

function logWorkerEvent(event: string, data: Record<string, unknown>): void {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      workerId: WORKER_ID,
      event,
      ...data
    })
  );
}

function withBackoff(attempts: number): Date {
  const base = 2 ** Math.max(0, attempts - 1);
  const delayMs = Math.min(300000, base * 1000);
  return new Date(Date.now() + delayMs);
}

async function requeueStuckJobs(): Promise<number> {
  const cutoff = new Date(Date.now() - LOCK_TIMEOUT_MS);
  const requeued = await prisma.generationJob.updateMany({
    where: {
      status: "running",
      lockedAt: { lt: cutoff }
    },
    data: {
      status: "pending",
      lockedAt: null,
      lockedBy: null,
      availableAt: new Date()
    }
  });

  return requeued.count;
}

async function claimNextJob(): Promise<GenerationJobRow | null> {
  const claimed = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe<GenerationJobRow[]>(
      `
      SELECT "id", "targetType", "targetId", "stage", "provider", "model", "attempts", "maxAttempts"
      FROM generation_job
      WHERE "status" = 'pending'::"GenerationJobStatus" AND "availableAt" <= now()
      ORDER BY "priority" DESC, "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
      `
    );

    const row = rows[0];
    if (!row) return null;

    await tx.generationJob.update({
      where: { id: row.id },
      data: {
        status: "running",
        startedAt: new Date(),
        lockedAt: new Date(),
        lockedBy: WORKER_ID,
        attempts: { increment: 1 }
      }
    });

    return row;
  });

  if (claimed) {
    logWorkerEvent("job.claimed", {
      jobId: claimed.id,
      targetType: claimed.targetType,
      targetId: claimed.targetId,
      stage: claimed.stage,
      attempts: claimed.attempts + 1,
      maxAttempts: claimed.maxAttempts
    });
  }

  return claimed;
}

async function enqueueCoverJob(input: { lessonNodeId: string }): Promise<void> {
  const idempotencyKey = `cover:lesson_node:${input.lessonNodeId}`;

  try {
    await prisma.generationJob.create({
      data: {
        targetType: "lesson_node",
        targetId: input.lessonNodeId,
        stage: "cover",
        status: "pending",
        provider: "openai",
        model: "gpt-image-1",
        maxAttempts: 5,
        priority: 0,
        idempotencyKey
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return;
    }
    throw error;
  }
}

function parseAISelection(input: { provider: string | null; model: string | null }): AISelection | undefined {
  const provider =
    input.provider === "openai" || input.provider === "ollama"
      ? (input.provider as AIProviderName)
      : undefined;
  const model = input.model?.trim() || undefined;

  if (!provider && !model) return undefined;
  return { provider, model };
}

function normalizeText(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

function sha256(input: string | Uint8Array): string {
  const hasher = createHash("sha256");
  hasher.update(input);
  return hasher.digest("hex");
}

function shortHash(input: string): string {
  return sha256(input).slice(0, 12);
}

function markdownToTtsText(markdown: string): string {
  return normalizeText(
    markdown
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[#>*_~\-]/g, " ")
  );
}

function mapLevelToScope(level: "basic" | "medium" | "advanced"): CourseScope {
  if (level === "basic") return "small";
  if (level === "advanced") return "large";
  return "medium";
}

function buildCatalogLessonPrompt(input: {
  language: "pt" | "en" | "es";
  courseTitle: string;
  courseDescription: string;
  moduleTitle: string;
  lessonTitle: string;
}): string {
  const languageLabel = input.language === "en" ? "English" : input.language === "es" ? "Espanol" : "Portugues (Brasil)";

  return `
Voce e um especialista em criacao de conteudo educacional.
Gere apenas Markdown puro, sem cercas de codigo.

Idioma obrigatorio: ${languageLabel}
Curso: ${input.courseTitle}
Descricao do curso: ${input.courseDescription}
Modulo: ${input.moduleTitle}
Licao: ${input.lessonTitle}

Estrutura obrigatoria:
- Titulo principal
- Objetivo da licao
- 3 a 5 secoes com explicacoes praticas
- Exemplos aplicados
- Checklist final de estudo

Regras:
- Conteudo claro, tecnico e direto
- Evitar texto generico
- Trazer exemplos concretos
- Tamanho entre 500 e 1200 palavras
`;
}

function buildFallbackCatalogLessonMarkdown(input: {
  lessonTitle: string;
  moduleTitle: string;
  courseTitle: string;
  language: "pt" | "en" | "es";
}): string {
  if (input.language === "en") {
    return `# ${input.lessonTitle}

## Objective
Understand the core concepts of **${input.lessonTitle}** in the context of **${input.courseTitle}**.

## Core Concepts
- Main definition and practical purpose
- How it connects to module **${input.moduleTitle}**
- Typical mistakes and how to avoid them

## Practical Application
1. Identify a real scenario where this topic is useful.
2. Apply the concept in a small exercise.
3. Validate results and refine your approach.

## Study Checklist
- I can explain this topic in my own words.
- I can apply it in at least one practical case.
- I know next steps to deepen this lesson.`;
  }

  if (input.language === "es") {
    return `# ${input.lessonTitle}

## Objetivo
Comprender los conceptos centrales de **${input.lessonTitle}** dentro de **${input.courseTitle}**.

## Conceptos clave
- Definicion principal y proposito practico
- Relacion con el modulo **${input.moduleTitle}**
- Errores comunes y como evitarlos

## Aplicacion practica
1. Identifica un escenario real para usar este tema.
2. Aplica el concepto en un ejercicio corto.
3. Revisa resultados y ajusta la implementacion.

## Checklist de estudio
- Puedo explicar el tema con mis palabras.
- Puedo aplicarlo en un caso practico.
- Se cuales son los proximos pasos para avanzar.`;
  }

  return `# ${input.lessonTitle}

## Objetivo
Compreender os conceitos centrais de **${input.lessonTitle}** no contexto de **${input.courseTitle}**.

## Conceitos essenciais
- Definicao principal e objetivo pratico
- Conexao com o modulo **${input.moduleTitle}**
- Erros comuns e como evitar

## Aplicacao pratica
1. Identifique um cenario real para usar o tema.
2. Execute um exercicio curto aplicando o conceito.
3. Revise o resultado e refine a abordagem.

## Checklist de estudo
- Consigo explicar o tema com minhas palavras.
- Consigo aplicar em um caso pratico.
- Sei quais proximos passos estudar.`;
}

async function generateCatalogLessonMarkdown(input: {
  language: "pt" | "en" | "es";
  courseTitle: string;
  courseDescription: string;
  moduleTitle: string;
  lessonTitle: string;
  provider: string | null;
  model: string | null;
}): Promise<string> {
  // Fallback local para manter pipeline funcional em ambientes sem provider externo.
  if (!process.env.OPENAI_API_KEY || (input.provider && input.provider !== "openai")) {
    return buildFallbackCatalogLessonMarkdown({
      lessonTitle: input.lessonTitle,
      moduleTitle: input.moduleTitle,
      courseTitle: input.courseTitle,
      language: input.language
    });
  }

  const model = input.model?.trim() || process.env.OPENAI_CATALOG_MODEL || "gpt-4.1-mini";
  const prompt = buildCatalogLessonPrompt({
    language: input.language,
    courseTitle: input.courseTitle,
    courseDescription: input.courseDescription,
    moduleTitle: input.moduleTitle,
    lessonTitle: input.lessonTitle
  });
  const requestPayload = {
    model,
    input: prompt,
    text: { format: { type: "text" } }
  };
  logModelInputPayload("OPENAI.RESPONSES.CATALOG_LESSON", {
    provider: "openai",
    model,
    endpoint: "https://api.openai.com/v1/responses",
    payload: requestPayload
  });
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify(requestPayload)
    });
  } catch (error) {
    await createModelAudit({
      stage: "catalog.lesson_content",
      provider: "openai",
      model,
      endpoint: "https://api.openai.com/v1/responses",
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: { networkError: true },
      errorMessage: error instanceof Error ? error.message : "Falha de rede ao chamar OpenAI."
    });
    throw error;
  }

  if (!response.ok) {
    const detail = await response.text();
    await createModelAudit({
      stage: "catalog.lesson_content",
      provider: "openai",
      model,
      endpoint: "https://api.openai.com/v1/responses",
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: requestPayload,
      outputPayload: { status: response.status, statusText: response.statusText, body: detail },
      errorMessage: `Falha ao gerar markdown da licao: ${detail || response.statusText}`
    });
    throw new Error(`Falha ao gerar markdown da licao: ${detail || response.statusText}`);
  }

  const data = (await response.json()) as {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };
  await createModelAudit({
    stage: "catalog.lesson_content",
    provider: "openai",
    model,
    endpoint: "https://api.openai.com/v1/responses",
    status: "succeeded",
    latencyMs: Date.now() - startedAt,
    inputPayload: requestPayload,
    outputPayload: data
  });

  const outputText = data.output_text?.trim();
  if (outputText) return outputText;

  const chunks =
    data.output
      ?.flatMap((item) => item.content ?? [])
      .filter((part) => part.type === "output_text" && typeof part.text === "string")
      .map((part) => String(part.text).trim())
      .filter(Boolean) ?? [];

  const merged = chunks.join("\n\n").trim();
  if (!merged) {
    throw new Error("Provider retornou conteudo vazio para lesson_content (catalog).");
  }
  return merged;
}

async function processCatalogLessonContentStage(job: Pick<GenerationJobRow, "targetType" | "targetId" | "provider" | "model">): Promise<void> {
  if (job.targetType !== "lesson") {
    throw new Error(`Stage lesson_content (catalog) requer targetType=lesson. Recebido: ${job.targetType}`);
  }

  const lesson = await prisma.catalogLesson.findUnique({
    where: { id: job.targetId },
    include: {
      content: true,
      module: {
        include: {
          courseVersion: {
            include: {
              variant: true
            }
          }
        }
      }
    }
  });

  if (!lesson) {
    throw new Error("Licao de catalogo nao encontrada para generation_job.");
  }

  if (lesson.content?.markdown?.trim()) {
    await prisma.catalogLesson.update({
      where: { id: lesson.id },
      data: { status: "active" }
    });
    return;
  }

  const markdown = await generateCatalogLessonMarkdown({
    language: lesson.module.courseVersion.variant.language,
    courseTitle: lesson.module.courseVersion.variant.title,
    courseDescription: lesson.module.courseVersion.variant.description,
    moduleTitle: lesson.module.title,
    lessonTitle: lesson.title,
    provider: job.provider,
    model: job.model
  });

  await prisma.catalogLessonContent.upsert({
    where: { lessonId: lesson.id },
    create: {
      lessonId: lesson.id,
      markdown,
      ttsStatus: "idle"
    },
    update: {
      markdown
    }
  });

  await prisma.catalogLesson.update({
    where: { id: lesson.id },
    data: { status: "active" }
  });
}

async function processOutlineStage(job: Pick<GenerationJobRow, "id" | "targetType" | "targetId" | "provider" | "model">): Promise<void> {
  if (job.targetType !== "course_variant") {
    throw new Error(`Stage outline requer targetType=course_variant. Recebido: ${job.targetType}`);
  }

  const variant = await prisma.courseVariant.findUnique({
    where: { id: job.targetId },
    include: {
      family: true,
      currentVersion: {
        include: {
          sourcePrompt: true
        }
      }
    }
  });

  if (!variant) {
    throw new Error("Course variant nao encontrado para stage outline.");
  }

  const promptText = normalizeText(
    variant.currentVersion?.sourcePrompt?.renderedPrompt || `${variant.title}. ${variant.description}`
  );
  const normalizedPrompt = promptText.toLowerCase();
  const promptHash = sha256(normalizedPrompt);
  const titleNormalized = normalizeText(variant.title).toLowerCase();
  const categoryId = variant.family.primaryCategoryId;
  const ai = parseAISelection({
    provider: job.provider,
    model: job.model || resolveCoursePlanModel(mapLevelToScope(variant.level))
  });

  // Deduplicacao deterministica #1:
  // Se este variant ja possui uma versao ativa com o mesmo prompt_hash e metadados normalizados,
  // reaproveita a versao em vez de gerar novamente.
  const duplicateByPrompt = await prisma.courseVersion.findFirst({
    where: {
      variantId: variant.id,
      status: { in: ["partial", "published"] },
      sourcePrompt: {
        is: {
          promptHash,
          titleNormalized,
          language: variant.language,
          level: variant.level,
          categoryId
        }
      }
    },
    orderBy: { versionNumber: "desc" },
    select: { id: true, generatedTitle: true, generatedSummary: true }
  });

  if (duplicateByPrompt?.generatedTitle && duplicateByPrompt?.generatedSummary) {
    await prisma.courseVariant.update({
      where: { id: variant.id },
      data: {
        title: duplicateByPrompt.generatedTitle || variant.title,
        description: duplicateByPrompt.generatedSummary || variant.description,
        currentVersionId: duplicateByPrompt.id,
        status: "active"
      }
    });
    logWorkerEvent("outline.deduplicated.prompt", {
      variantId: variant.id,
      reusedVersionId: duplicateByPrompt.id,
      promptHash
    });
    return;
  }

  const template = await prisma.promptTemplate.findFirst({
    where: { kind: "outline" },
    orderBy: { version: "desc" }
  });

  const rawPlan = await buildCoursePlan({
    prompt: promptText,
    orderingMode: "foundational",
    scope: mapLevelToScope(variant.level),
    ai
  });

  const plan = validateCoursePlan(expandSteps(expandPhases(rawPlan)));
  const outlineHash = sha256(JSON.stringify(plan));

  // Deduplicacao deterministica #2:
  // Mesmo outline para o mesmo variant nao gera nova versao.
  const duplicateByOutline = await prisma.courseVersion.findFirst({
    where: {
      variantId: variant.id,
      outlineHash,
      status: { in: ["partial", "published"] }
    },
    orderBy: { versionNumber: "desc" },
    select: { id: true, generatedTitle: true, generatedSummary: true }
  });

  if (duplicateByOutline?.generatedTitle && duplicateByOutline?.generatedSummary) {
    await prisma.courseVariant.update({
      where: { id: variant.id },
      data: {
        title: duplicateByOutline.generatedTitle || variant.title,
        description: duplicateByOutline.generatedSummary || variant.description,
        currentVersionId: duplicateByOutline.id,
        status: "active"
      }
    });
    logWorkerEvent("outline.deduplicated.outline", {
      variantId: variant.id,
      reusedVersionId: duplicateByOutline.id,
      outlineHash
    });
    return;
  }

  const generationPrompt =
    variant.currentVersion?.sourcePrompt ??
    (await prisma.generationPrompt.create({
      data: {
        templateId: template?.id,
        renderedPrompt: promptText,
        normalizedPrompt,
        promptHash,
        titleNormalized,
        language: variant.language,
        level: variant.level,
        categoryId
      }
    }));

  const created = variant.currentVersion
    ? await prisma.courseVersion.update({
        where: { id: variant.currentVersion.id },
        data: {
          generationJobId: job.id,
          sourcePromptId: generationPrompt.id,
          generatedTitle: plan.title,
          generatedSummary: plan.summary,
          outlineHash,
          status: "partial",
          generationStage: "substeps",
          modules: {
            deleteMany: {},
            create: plan.phases.map((phase, phaseIndex) => ({
              title: phase.title,
              sortOrder: phaseIndex + 1,
              lessons: {
                create: phase.steps.map((step, stepIndex) => ({
                  title: step.title,
                  sortOrder: stepIndex + 1,
                  status: "draft"
                }))
              }
            }))
          }
        }
      })
    : await prisma.courseVersion.create({
        data: {
          variantId: variant.id,
          versionNumber: 1,
          generationJobId: job.id,
          sourcePromptId: generationPrompt.id,
          generatedTitle: plan.title,
          generatedSummary: plan.summary,
          outlineHash,
          status: "partial",
          generationStage: "substeps",
          modules: {
            create: plan.phases.map((phase, phaseIndex) => ({
              title: phase.title,
              sortOrder: phaseIndex + 1,
              lessons: {
                create: phase.steps.map((step, stepIndex) => ({
                  title: step.title,
                  sortOrder: stepIndex + 1,
                  status: "draft"
                }))
              }
            }))
          }
        }
      });

  await prisma.courseVariant.update({
    where: { id: variant.id },
    data: {
      title: plan.title,
      description: plan.summary,
      currentVersionId: created.id,
      status: "active"
    }
  });
}

async function processLessonTtsStage(job: Pick<GenerationJobRow, "id" | "targetType" | "targetId">): Promise<void> {
  if (job.targetType !== "lesson") {
    throw new Error(`Stage tts requer targetType=lesson. Recebido: ${job.targetType}`);
  }

  const content = await prisma.catalogLessonContent.findUnique({
    where: { lessonId: job.targetId }
  });

  if (!content?.markdown) {
    throw new Error("Lesson content nao encontrado para geracao TTS.");
  }

  await prisma.catalogLessonContent.update({
    where: { lessonId: job.targetId },
    data: { ttsStatus: "running" }
  });

  const text = markdownToTtsText(content.markdown);
  if (!text) {
    throw new Error("Conteudo vazio para TTS.");
  }

  const ttsPayload = {
    model: "kokoro",
    input: text,
    voice: KOKORO_TTS_VOICE,
    speed: Number.isFinite(KOKORO_TTS_SPEED) ? KOKORO_TTS_SPEED : 0.8
  };
  logModelInputPayload("KOKORO.TTS.LESSON", {
    provider: "kokoro",
    model: "kokoro",
    endpoint: KOKORO_TTS_ENDPOINT,
    payload: ttsPayload
  });

  const startedAt = Date.now();
  const upstream = await fetch(KOKORO_TTS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ttsPayload)
  });

  if (!upstream.ok) {
    const detail = await upstream.text();
    await createModelAudit({
      jobId: job.id,
      stage: "tts",
      targetType: "lesson",
      targetId: job.targetId,
      provider: "kokoro",
      model: "kokoro",
      endpoint: KOKORO_TTS_ENDPOINT,
      status: "failed",
      latencyMs: Date.now() - startedAt,
      inputPayload: ttsPayload,
      outputPayload: { status: upstream.status, statusText: upstream.statusText, body: detail },
      errorMessage: `Falha no provider TTS: ${detail || upstream.statusText}`
    });
    throw new Error(`Falha no provider TTS: ${detail || upstream.statusText}`);
  }

  const arrayBuffer = await upstream.arrayBuffer();
  const mimeType = upstream.headers.get("content-type") || "audio/mpeg";
  const bytes = new Uint8Array(arrayBuffer);
  await createModelAudit({
    jobId: job.id,
    stage: "tts",
    targetType: "lesson",
    targetId: job.targetId,
    provider: "kokoro",
    model: "kokoro",
    endpoint: KOKORO_TTS_ENDPOINT,
    status: "succeeded",
    latencyMs: Date.now() - startedAt,
    inputPayload: ttsPayload,
    outputPayload: { contentType: mimeType, sizeBytes: bytes.byteLength }
  });
  const storage = createAssetStorage();
  const uploaded = await storage.uploadImage({
    keyHint: `lesson-${job.targetId}-tts`,
    bytes,
    mimeType
  });

  const asset = await prisma.asset.create({
    data: {
      kind: "lesson_audio",
      storageProvider: resolveAssetStorageProvider(),
      path: uploaded.storageKey,
      publicUrl: uploaded.url,
      mimeType,
      sizeBytes: bytes.byteLength,
      checksum: sha256(bytes),
      status: "succeeded"
    }
  });

  await prisma.catalogLessonContent.update({
    where: { lessonId: job.targetId },
    data: {
      ttsStatus: "succeeded",
      audioAssetId: asset.id
    }
  });
}

function markdownToPlainText(markdown: string): string {
  return normalizeText(
    markdown
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/[*_~>-]/g, " ")
  );
}

function escapePdfText(input: string): string {
  return input.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildSimplePdfBytes(input: { title: string; text: string }): Uint8Array {
  const lines = [input.title, ...input.text.split(/\n+/)].map((line) => line.trim()).filter(Boolean).slice(0, 120);
  let y = 800;
  const contentLines: string[] = ["BT", "/F1 11 Tf"];

  for (const line of lines) {
    const trimmed = line.slice(0, 110);
    contentLines.push(`72 ${y} Td (${escapePdfText(trimmed)}) Tj`);
    y -= 14;
    if (y < 72) break;
  }
  contentLines.push("ET");
  const stream = contentLines.join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Uint8Array(Buffer.from(pdf, "utf8"));
}

function crc32(input: Uint8Array): number {
  let crc = 0 ^ -1;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= input[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ -1) >>> 0;
}

function u16(value: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(value & 0xffff, 0);
  return b;
}

function u32(value: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(value >>> 0, 0);
  return b;
}

function createZipNoCompression(entries: Array<{ name: string; data: Uint8Array; storeUncompressed?: boolean }>): Uint8Array {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const fileName = Buffer.from(entry.name, "utf8");
    const data = Buffer.from(entry.data);
    const checksum = crc32(entry.data);
    const method = 0;

    const localHeader = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(method),
      u16(0),
      u16(0),
      u32(checksum),
      u32(data.length),
      u32(data.length),
      u16(fileName.length),
      u16(0),
      fileName
    ]);

    localParts.push(localHeader, data);

    const centralHeader = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(method),
      u16(0),
      u16(0),
      u32(checksum),
      u32(data.length),
      u32(data.length),
      u16(fileName.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      fileName
    ]);
    centralParts.push(centralHeader);

    offset += localHeader.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endOfCentralDirectory = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(centralDirectory.length),
    u32(offset),
    u16(0)
  ]);

  return new Uint8Array(Buffer.concat([...localParts, centralDirectory, endOfCentralDirectory]));
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function markdownToSimpleHtml(markdown: string): string {
  const lines = markdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`);
  return lines.join("\n");
}

function buildEpubBytes(input: { title: string; markdown: string; language: "pt" | "en" | "es" }): Uint8Array {
  const title = escapeHtml(input.title);
  const htmlBody = markdownToSimpleHtml(input.markdown);
  const mimetype = Buffer.from("application/epub+zip", "utf8");
  const containerXml = Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
    "utf8"
  );
  const contentOpf = Buffer.from(
    `<?xml version="1.0" encoding="utf-8"?>
<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${shortHash(title + input.language)}</dc:identifier>
    <dc:title>${title}</dc:title>
    <dc:language>${input.language}</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="chapter1" href="text/chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chapter1"/>
  </spine>
</package>`,
    "utf8"
  );
  const toc = Buffer.from(
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>TOC</title></head>
  <body>
    <nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops">
      <ol><li><a href="text/chapter1.xhtml">${title}</a></li></ol>
    </nav>
  </body>
</html>`,
    "utf8"
  );
  const chapter = Buffer.from(
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>${title}</title></head>
  <body>
    <h1>${title}</h1>
    ${htmlBody}
  </body>
</html>`,
    "utf8"
  );

  return createZipNoCompression([
    { name: "mimetype", data: new Uint8Array(mimetype) },
    { name: "META-INF/container.xml", data: new Uint8Array(containerXml) },
    { name: "OEBPS/content.opf", data: new Uint8Array(contentOpf) },
    { name: "OEBPS/toc.xhtml", data: new Uint8Array(toc) },
    { name: "OEBPS/text/chapter1.xhtml", data: new Uint8Array(chapter) }
  ]);
}

async function processLessonExportStage(job: Pick<GenerationJobRow, "id" | "targetType" | "targetId" | "model">): Promise<void> {
  if (job.targetType !== "lesson_export") {
    throw new Error(`Stage tts (export) requer targetType=lesson_export. Recebido: ${job.targetType}`);
  }

  const format = job.model === "epub" ? "epub" : "pdf";
  const lesson = await prisma.catalogLesson.findUnique({
    where: { id: job.targetId },
    include: {
      content: true,
      module: {
        include: {
          courseVersion: {
            include: {
              variant: true
            }
          }
        }
      }
    }
  });

  if (!lesson?.content?.markdown?.trim()) {
    throw new Error("Licao sem markdown para geracao de export.");
  }

  const kind = format === "pdf" ? "pdf" : "epub";
  const existing = await prisma.asset.findFirst({
    where: {
      kind,
      status: "succeeded",
      createdByJob: {
        is: {
          stage: "tts",
          targetType: "lesson_export",
          targetId: lesson.id,
          model: format,
          status: "succeeded"
        }
      }
    },
    select: { id: true }
  });
  if (existing) return;

  const bytes =
    format === "pdf"
      ? buildSimplePdfBytes({
          title: lesson.title,
          text: markdownToPlainText(lesson.content.markdown)
        })
      : buildEpubBytes({
          title: lesson.title,
          markdown: lesson.content.markdown,
          language: lesson.module.courseVersion.variant.language
        });
  const mimeType = format === "pdf" ? "application/pdf" : "application/epub+zip";
  const storage = createAssetStorage();
  const uploaded = await storage.uploadImage({
    keyHint: `lesson-${lesson.id}-${format}`,
    bytes,
    mimeType
  });

  await prisma.asset.create({
    data: {
      kind,
      storageProvider: resolveAssetStorageProvider(),
      path: uploaded.storageKey,
      publicUrl: uploaded.url,
      mimeType,
      sizeBytes: bytes.byteLength,
      checksum: sha256(bytes),
      status: "succeeded",
      createdByJobId: job.id
    }
  });
}

async function processByStage(job: Pick<GenerationJobRow, "id" | "stage" | "targetType" | "targetId" | "provider" | "model">): Promise<void> {
  switch (job.stage) {
    case "outline": {
      await processOutlineStage(job);
      return;
    }
    case "substeps": {
      if (job.targetType !== "lesson") {
        throw new Error(`Stage substeps requer targetType=lesson. Recebido: ${job.targetType}`);
      }
      const repository = new PrismaLearningRepository();
      const useCase = new GenerateSubstepsUseCase(repository);
      await useCase.execute(job.targetId);
      return;
    }
    case "lesson_content": {
      if (job.targetType === "lesson_node") {
        const repository = new PrismaLearningRepository();
        const assetRepository = new PrismaLessonAssetRepository();
        const useCase = new GenerateLessonContentUseCase(repository, assetRepository);
        const output = await useCase.execute({
          nodeId: job.targetId,
          selection: {
            provider: "openai",
            model: "gpt-4.1-mini"
          }
        });
        if (output.imagePlan.shouldGenerate) {
          await enqueueCoverJob({ lessonNodeId: job.targetId });
        }
        return;
      }

      if (job.targetType !== "lesson") {
        throw new Error(`Stage lesson_content requer targetType=lesson_node|lesson. Recebido: ${job.targetType}`);
      }
      await processCatalogLessonContentStage(job);
      return;
    }
    case "cover": {
      if (job.targetType !== "lesson_node") {
        throw new Error(`Stage cover requer targetType=lesson_node. Recebido: ${job.targetType}`);
      }
      const repository = new PrismaLessonAssetRepository();
      const provider = new OpenAIImageProvider();
      const storage = createAssetStorage();
      const useCase = new GenerateLessonAssetsUseCase(repository, provider, storage);
      await useCase.execute({ lessonNodeId: job.targetId });
      return;
    }
    case "tts": {
      if (job.targetType === "lesson_export") {
        await processLessonExportStage(job);
        return;
      }
      await processLessonTtsStage(job);
      return;
    }
    default:
      throw new Error(`Stage nao suportado: ${String(job.stage)}`);
  }
}

async function finishJob(input: {
  id: string;
  status: GenerationJobStatus;
  error?: string;
  nextAvailableAt?: Date;
}): Promise<void> {
  await prisma.generationJob.update({
    where: { id: input.id },
    data: {
      status: input.status,
      error: input.status === "failed" ? input.error?.slice(0, 2000) : null,
      lastError: input.error?.slice(0, 2000) ?? null,
      finishedAt: input.status === "succeeded" || input.status === "failed" ? new Date() : null,
      availableAt: input.nextAvailableAt,
      lockedAt: null,
      lockedBy: null
    }
  });
}

async function processJob(job: GenerationJobRow): Promise<void> {
  const nextAttempts = job.attempts + 1;
  const startedAt = Date.now();

  try {
    await processByStage(job);
    await finishJob({ id: job.id, status: "succeeded" });
    logWorkerEvent("job.succeeded", {
      jobId: job.id,
      targetType: job.targetType,
      targetId: job.targetId,
      stage: job.stage,
      attempts: nextAttempts,
      durationMs: Date.now() - startedAt
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido no worker.";
    if (job.stage === "tts" && job.targetType === "lesson") {
      await prisma.catalogLessonContent.updateMany({
        where: { lessonId: job.targetId },
        data: { ttsStatus: "failed" }
      });
    }
    if (nextAttempts >= job.maxAttempts) {
      await finishJob({ id: job.id, status: "failed", error: message });
      logWorkerEvent("job.failed", {
        jobId: job.id,
        targetType: job.targetType,
        targetId: job.targetId,
        stage: job.stage,
        attempts: nextAttempts,
        maxAttempts: job.maxAttempts,
        durationMs: Date.now() - startedAt,
        error: message
      });
      return;
    }

    await finishJob({
      id: job.id,
      status: "pending",
      error: message,
      nextAvailableAt: withBackoff(nextAttempts)
    });
    logWorkerEvent("job.retry_scheduled", {
      jobId: job.id,
      targetType: job.targetType,
      targetId: job.targetId,
      stage: job.stage,
      attempts: nextAttempts,
      maxAttempts: job.maxAttempts,
      durationMs: Date.now() - startedAt,
      error: message
    });
  }
}

async function run(): Promise<void> {
  logWorkerEvent("worker.started", { pollIntervalMs: POLL_INTERVAL_MS, lockTimeoutMs: LOCK_TIMEOUT_MS });
  let idleLoops = 0;

  setInterval(() => {
    void requeueStuckJobs()
      .then((count) => {
        if (count > 0) {
          logWorkerEvent("jobs.requeued_stuck", { count });
        }
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        logWorkerEvent("watchdog.error", { error: message });
      });
  }, Math.max(POLL_INTERVAL_MS, 10000));

  for (;;) {
    const job = await claimNextJob();

    if (!job) {
      idleLoops += 1;
      if (idleLoops % 20 === 0) {
        const [pending, running] = await Promise.all([
          prisma.generationJob.count({ where: { status: "pending" } }),
          prisma.generationJob.count({ where: { status: "running" } })
        ]);
        logWorkerEvent("worker.idle", { pending, running, idleLoops });
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      continue;
    }

    idleLoops = 0;
    await processJob(job);
  }
}

run().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  logWorkerEvent("worker.crashed", { error: message });
  process.exit(1);
});
