import { createHash } from "node:crypto";
import type { CourseLanguage, CourseLevel } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/infra/prisma/client";
import { parseResourceId } from "@/shared/validation/parse-id";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";
import { assertLegacyCourseCreationEnabled } from "@/shared/config/legacy-course-creation";

type InputBody = {
  prompt?: string;
  language?: string;
  level?: string;
  scope?: string;
};

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 8);
}

function toSlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function inferTitleFromPrompt(prompt: string): string {
  const clean = normalizeText(prompt);
  const trimmed = clean.replace(/^[\W_]+/, "").slice(0, 90).trim();
  if (!trimmed) return "Curso gerado por IA";
  return trimmed.length >= 8 ? trimmed : `Curso sobre ${trimmed}`;
}

function parseLanguage(value: unknown): CourseLanguage {
  const parsed = String(value ?? "pt").trim().toLowerCase();
  if (parsed === "en" || parsed === "es") return parsed;
  return "pt";
}

function parseLevel(value: unknown): CourseLevel {
  const parsed = String(value ?? "basic").trim().toLowerCase();
  if (parsed === "medium" || parsed === "advanced") return parsed;
  return "basic";
}

function levelFromScope(value: unknown): CourseLevel | undefined {
  const parsed = String(value ?? "").trim().toLowerCase();
  if (parsed === "small") return "basic";
  if (parsed === "medium") return "medium";
  if (parsed === "large") return "advanced";
  return undefined;
}

function resolveOutlineModel(level: CourseLevel): string {
  if (level === "advanced") return "gpt-5";
  return "gpt-4.1-mini";
}

export async function POST(request: Request) {
  try {
    assertLegacyCourseCreationEnabled();
    const body = (await request.json().catch(() => ({}))) as InputBody;
    const prompt = normalizeText(String(body.prompt ?? ""));
    if (prompt.length < 4) {
      throw validationError("Prompt deve ter ao menos 4 caracteres.");
    }

    const language = parseLanguage(body.language);
    const level = parseLevel(body.level ?? levelFromScope(body.scope));
    const title = inferTitleFromPrompt(prompt);
    console.log(
      JSON.stringify({
        event: "course.create.input_payload",
        language,
        level,
        scope: String(body.scope ?? ""),
        prompt
      })
    );
    const familySlug = `${toSlug(title) || "curso"}-${shortHash(`${title}::${prompt}`)}`;

    const created = await prisma.$transaction(async (tx) => {
      const family = await tx.courseFamily.upsert({
        where: { slug: familySlug },
        create: {
          slug: familySlug,
          status: "active"
        },
        update: {
          status: "active"
        },
        select: { id: true }
      });

      const upserted = await tx.courseVariant.upsert({
        where: {
          familyId_language_level: {
            familyId: family.id,
            language,
            level
          }
        },
        create: {
          familyId: family.id,
          language,
          level,
          title,
          description: "Resumo em geracao.",
          status: "active"
        },
        update: {
          title,
          description: "Resumo em geracao.",
          status: "active"
        },
        select: { id: true, currentVersionId: true }
      });

      const normalizedPrompt = prompt.toLowerCase();
      const promptHash = createHash("sha256").update(normalizedPrompt).digest("hex");

      const generationPrompt = await tx.generationPrompt.create({
        data: {
          renderedPrompt: prompt,
          normalizedPrompt,
          promptHash,
          titleNormalized: title.toLowerCase(),
          language,
          level
        },
        select: { id: true }
      });

      const latest = await tx.courseVersion.findFirst({
        where: { variantId: upserted.id },
        orderBy: { versionNumber: "desc" },
        select: { versionNumber: true }
      });
      const nextVersion = (latest?.versionNumber || 0) + 1;

      const version = await tx.courseVersion.create({
        data: {
          variantId: upserted.id,
          versionNumber: nextVersion,
          status: "draft",
          generationStage: "outline",
          sourcePromptId: generationPrompt.id
        },
        select: { id: true, versionNumber: true }
      });

      await tx.courseVariant.update({
        where: { id: upserted.id },
        data: { currentVersionId: version.id }
      });

      return {
        variantId: upserted.id,
        versionNumber: version.versionNumber
      };
    });

    const idempotencyKey = `outline:course_variant:${created.variantId}:v${created.versionNumber}`;
    let jobId: string | null = null;
    try {
      const createdJob = await prisma.generationJob.create({
        data: {
          targetType: "course_variant",
          targetId: parseResourceId(created.variantId, "courseVariantId"),
          stage: "outline",
          status: "pending",
          provider: "openai",
          model: resolveOutlineModel(level),
          maxAttempts: 5,
          priority: 0,
          idempotencyKey
        }
      });
      jobId = createdJob.id;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
        throw error;
      }
      const existingJob = await prisma.generationJob.findFirst({
        where: { idempotencyKey },
        orderBy: { createdAt: "desc" },
        select: { id: true }
      });
      jobId = existingJob?.id || null;
    }

    return Response.json(
      {
        course: { id: created.variantId },
        job: jobId ? { id: jobId } : null
      },
      { status: 202 }
    );
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
