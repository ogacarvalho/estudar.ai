import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/shared/infra/prisma/client";

type Language = "pt" | "en" | "es";
type Level = "basic" | "medium" | "advanced";

type CliOptions = {
  topicsFile: string;
  maxTopics: number;
  languages: Language[];
  levels: Level[];
  enqueueOutline: boolean;
  onlyWithoutCurrentVersion: boolean;
  categorySlug?: string;
};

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

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parseList<T extends string>(
  value: string | undefined,
  allowed: T[],
  fallback: T[]
): T[] {
  if (!value?.trim()) return fallback;
  const parsed = value
    .split(",")
    .map((item) => item.trim())
    .filter((item): item is T => allowed.includes(item as T));

  if (!parsed.length) return fallback;
  return Array.from(new Set(parsed));
}

function parseOptions(argv: string[]): CliOptions {
  const raw = new Map<string, string>();

  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const [key, value] = arg.slice(2).split("=");
    raw.set(key, value ?? "1");
  }

  const topicsFile = raw.get("topics-file")?.trim();
  if (!topicsFile) {
    throw new Error("Parametro obrigatorio ausente: --topics-file=./caminho/para/topics.txt");
  }

  const maxTopics = Number(raw.get("max-topics") || "1000");

  return {
    topicsFile,
    maxTopics: Number.isFinite(maxTopics) && maxTopics > 0 ? Math.floor(maxTopics) : 1000,
    languages: parseList(raw.get("languages"), ALLOWED_LANGUAGES, ["pt", "en", "es"]),
    levels: parseList(raw.get("levels"), ALLOWED_LEVELS, ["basic"]),
    enqueueOutline: parseBoolean(raw.get("enqueue-outline"), true),
    onlyWithoutCurrentVersion: parseBoolean(raw.get("only-without-current-version"), true),
    categorySlug: raw.get("category-slug")?.trim() || undefined
  };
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

async function loadTopics(filePath: string, maxTopics: number): Promise<string[]> {
  const absolute = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  const raw = await fs.readFile(absolute, "utf8");

  const topics = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map(normalizeText);

  return Array.from(new Set(topics)).slice(0, maxTopics);
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const topics = await loadTopics(options.topicsFile, options.maxTopics);

  if (!topics.length) {
    throw new Error("Nenhum topico valido encontrado no arquivo informado.");
  }

  const category = options.categorySlug
    ? await prisma.category.findUnique({
        where: { slug: options.categorySlug },
        select: { id: true, slug: true }
      })
    : null;

  if (options.categorySlug && !category) {
    throw new Error(`Categoria nao encontrada: ${options.categorySlug}`);
  }

  let familiesCreated = 0;
  let familiesReused = 0;
  let variantsCreated = 0;
  let variantsUpdated = 0;
  let outlineJobsInserted = 0;
  let outlineJobsExisting = 0;

  for (const topic of topics) {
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

    if (existingFamily) familiesReused += 1;
    else familiesCreated += 1;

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

    for (const language of options.languages) {
      for (const level of options.levels) {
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

        if (existingVariant) variantsUpdated += 1;
        else variantsCreated += 1;

        if (!options.enqueueOutline) continue;
        if (options.onlyWithoutCurrentVersion && variant.currentVersionId) continue;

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

  console.log(
    JSON.stringify(
      {
        topicCount: topics.length,
        languages: options.languages,
        levels: options.levels,
        category: category?.slug || null,
        enqueueOutline: options.enqueueOutline,
        onlyWithoutCurrentVersion: options.onlyWithoutCurrentVersion,
        familiesCreated,
        familiesReused,
        variantsCreated,
        variantsUpdated,
        outlineJobsInserted,
        outlineJobsExisting
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[seed-catalog-at-scale] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
