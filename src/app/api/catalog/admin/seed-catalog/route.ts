import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { assertCatalogAdminToken } from "@/modules/catalog/presentation/http/utils/catalog-admin-auth";
import { prisma } from "@/shared/infra/prisma/client";
import { mapErrorToHttpResponse, validationError } from "@/shared/kernel/http-error-mapper";

type Language = "pt" | "en" | "es";
type Level = "basic" | "medium" | "advanced";

const ALLOWED_LANGUAGES: Language[] = ["pt", "en", "es"];
const ALLOWED_LEVELS: Level[] = ["basic", "medium", "advanced"];

function toSlug(value: string): string {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return base || "curso";
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 8);
}

function parseStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => String(item ?? "").trim())
    .filter(Boolean);
}

function parseLanguageArray(input: unknown, fallback: Language[]): Language[] {
  const raw = parseStringArray(input);
  if (!raw.length) return fallback;
  const parsed = raw.filter((item): item is Language => ALLOWED_LANGUAGES.includes(item as Language));
  if (!parsed.length) throw validationError("languages invalido.");
  return Array.from(new Set(parsed));
}

function parseLevelArray(input: unknown, fallback: Level[]): Level[] {
  const raw = parseStringArray(input);
  if (!raw.length) return fallback;
  const parsed = raw.filter((item): item is Level => ALLOWED_LEVELS.includes(item as Level));
  if (!parsed.length) throw validationError("levels invalido.");
  return Array.from(new Set(parsed));
}

function parsePositiveInt(value: unknown, fallback: number, min = 1, max = 500): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function formatTitle(topic: string, language: Language, level: Level): string {
  const levelLabel = level === "basic" ? "Basic" : level === "medium" ? "Medium" : "Advanced";
  if (language === "en") return `${topic} ${levelLabel} Course`;
  if (language === "es") {
    const label = level === "basic" ? "Basico" : level === "medium" ? "Intermedio" : "Avanzado";
    return `Curso ${label} de ${topic}`;
  }
  const label = level === "basic" ? "Basico" : level === "medium" ? "Intermediario" : "Avancado";
  return `Curso ${label} de ${topic}`;
}

function formatDescription(topic: string, language: Language, level: Level): string {
  if (language === "en") {
    return `AI-generated ${level} learning path about ${topic}, focused on practical outcomes and progressive skills.`;
  }
  if (language === "es") {
    return `Ruta de aprendizaje ${level} sobre ${topic}, generada por IA con enfoque practico y progresivo.`;
  }
  return `Trilha ${level} sobre ${topic}, gerada por IA com foco pratico e progressao de habilidades.`;
}

export async function POST(request: Request) {
  try {
    assertCatalogAdminToken(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const topics = parseStringArray(body.topics);
    if (!topics.length) {
      throw validationError("topics obrigatorio (array de strings).");
    }

    const maxTopics = parsePositiveInt(body.maxTopics, 120, 1, 1000);
    const languages = parseLanguageArray(body.languages, ["pt", "en", "es"]);
    const levels = parseLevelArray(body.levels, ["basic"]);
    const enqueueOutline = parseBoolean(body.enqueueOutline, true);
    const onlyWithoutCurrentVersion = parseBoolean(body.onlyWithoutCurrentVersion, true);
    const categorySlug = String(body.categorySlug ?? "").trim() || undefined;

    const selectedTopics = topics.slice(0, maxTopics).map((topic) => normalizeText(topic));

    const category = categorySlug
      ? await prisma.category.findUnique({
          where: { slug: categorySlug },
          select: { id: true, slug: true }
        })
      : null;

    if (categorySlug && !category) {
      throw validationError("categorySlug nao encontrado.");
    }

    let familiesCreated = 0;
    let familiesReused = 0;
    let variantsCreated = 0;
    let variantsUpdated = 0;
    let outlineJobsInserted = 0;
    let outlineJobsExisting = 0;

    for (const topic of selectedTopics) {
      const familySlug = `${toSlug(topic)}-${shortHash(`${topic}::${category?.id || "no-category"}`)}`;

      const existingFamily = await prisma.courseFamily.findUnique({
        where: { slug: familySlug },
        select: { id: true }
      });

      const family = await prisma.courseFamily.upsert({
        where: { slug: familySlug },
        create: {
          slug: familySlug,
          status: "active",
          primaryCategoryId: category?.id || null
        },
        update: {
          status: "active",
          primaryCategoryId: category?.id || null
        },
        select: { id: true }
      });

      if (existingFamily) {
        familiesReused += 1;
      } else {
        familiesCreated += 1;
      }

      if (category?.id) {
        await prisma.courseFamilyCategory.upsert({
          where: {
            familyId_categoryId: {
              familyId: family.id,
              categoryId: category.id
            }
          },
          create: {
            familyId: family.id,
            categoryId: category.id,
            isPrimary: true
          },
          update: {
            isPrimary: true
          }
        });
      }

      for (const language of languages) {
        for (const level of levels) {
          const existingVariant = await prisma.courseVariant.findUnique({
            where: {
              familyId_language_level: {
                familyId: family.id,
                language,
                level
              }
            },
            select: { id: true, currentVersionId: true }
          });

          const variant = await prisma.courseVariant.upsert({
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
              title: formatTitle(topic, language, level),
              description: formatDescription(topic, language, level),
              status: "active"
            },
            update: {
              title: formatTitle(topic, language, level),
              description: formatDescription(topic, language, level),
              status: "active"
            },
            select: { id: true, currentVersionId: true }
          });

          if (existingVariant) {
            variantsUpdated += 1;
          } else {
            variantsCreated += 1;
          }

          if (!enqueueOutline) continue;
          if (onlyWithoutCurrentVersion && variant.currentVersionId) continue;

          try {
            await prisma.generationJob.create({
              data: {
                targetType: "course_variant",
                targetId: variant.id,
                stage: "outline",
                status: "pending",
                maxAttempts: 5,
                priority: 0,
                idempotencyKey: `outline:course_variant:${variant.id}`
              }
            });
            outlineJobsInserted += 1;
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
              outlineJobsExisting += 1;
              continue;
            }
            throw error;
          }
        }
      }
    }

    return Response.json({
      topicCount: selectedTopics.length,
      languages,
      levels,
      category: category?.slug || null,
      familiesCreated,
      familiesReused,
      variantsCreated,
      variantsUpdated,
      outlineJobsInserted,
      outlineJobsExisting
    });
  } catch (error) {
    return mapErrorToHttpResponse(error);
  }
}
