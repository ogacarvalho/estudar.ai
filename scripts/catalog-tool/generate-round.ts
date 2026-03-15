import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { logModelInputPayload } from "../../src/lib/ai/ai-logger";
import { prisma } from "../../src/shared/infra/prisma/client";

type CliOptions = {
  roundKey: string;
  mainCategories: number;
  subcategoriesPerMain: number;
  coursesPerSubcategory: number;
  language: "pt" | "en" | "es";
  level: "basic" | "medium" | "advanced";
  model: string;
  dryRun: boolean;
};

type TaxonomyResponse = {
  mainCategories: Array<{
    name: string;
    subcategories: Array<{ name: string }>;
  }>;
};

type SuggestionsResponse = {
  suggestions: Array<{
    title: string;
    subtitle?: string;
    userPrompt: string;
    coverPromptSuggestion?: string;
    marketSignal?: string;
  }>;
};

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (!raw) return fallback;
  const value = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(value)) return true;
  if (["0", "false", "no", "off"].includes(value)) return false;
  return fallback;
}

function parseIntArg(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function parseOptions(argv: string[]): CliOptions {
  const map = new Map<string, string>();

  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const [key, value] = arg.slice(2).split("=");
    map.set(key, value ?? "1");
  }

  const roundKey = map.get("round-key")?.trim();
  if (!roundKey) {
    throw new Error("Parametro obrigatorio ausente: --round-key=2026-03-wave-01");
  }

  const language = (map.get("language")?.trim() as CliOptions["language"] | undefined) ?? "pt";
  if (!["pt", "en", "es"].includes(language)) {
    throw new Error("language invalido. Use: pt | en | es");
  }

  const level = (map.get("level")?.trim() as CliOptions["level"] | undefined) ?? "basic";
  if (!["basic", "medium", "advanced"].includes(level)) {
    throw new Error("level invalido. Use: basic | medium | advanced");
  }

  return {
    roundKey,
    mainCategories: parseIntArg(map.get("main-categories"), 10, 1, 30),
    subcategoriesPerMain: parseIntArg(map.get("subcategories-per-main"), 3, 1, 20),
    coursesPerSubcategory: parseIntArg(map.get("courses-per-subcategory"), 3, 1, 20),
    language,
    level,
    model: map.get("model")?.trim() || process.env.OPENAI_CATALOG_MODEL || "gpt-4.1-mini",
    dryRun: parseBoolean(map.get("dry-run"), false)
  };
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeTitle(value: string): string {
  return normalizeText(value).toLowerCase();
}

function toSlug(value: string): string {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return base || "categoria";
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function shortHash(value: string): string {
  return sha256(value).slice(0, 8);
}

function extractOutputText(data: unknown): string {
  if (!data || typeof data !== "object") return "";

  const maybe = data as {
    output_text?: unknown;
    output?: Array<{
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (typeof maybe.output_text === "string" && maybe.output_text.trim()) {
    return maybe.output_text.trim();
  }

  const chunks =
    maybe.output
      ?.flatMap((item) => item.content ?? [])
      .filter((item) => item.type === "output_text" && typeof item.text === "string")
      .map((item) => item.text!.trim())
      .filter(Boolean) ?? [];

  return chunks.join("\n").trim();
}

function extractJsonBlock<T>(raw: string): T {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");

  if (start < 0 || end < 0 || end <= start) {
    throw new Error("Nao foi possivel extrair JSON da resposta do modelo.");
  }

  return JSON.parse(raw.slice(start, end + 1)) as T;
}

async function callOpenAIJson<T>(input: { model: string; stage: string; prompt: string }): Promise<T> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY nao configurada.");
  }

  const payload = {
    model: input.model,
    input: input.prompt,
    text: {
      format: {
        type: "text"
      }
    }
  };

  logModelInputPayload(`OPENAI.RESPONSES.${input.stage.toUpperCase()}`, {
    provider: "openai",
    model: input.model,
    endpoint: "https://api.openai.com/v1/responses",
    payload
  });

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Falha ao chamar OpenAI (${response.status}): ${detail}`);
  }

  const body = (await response.json()) as unknown;
  const raw = extractOutputText(body);

  if (!raw) {
    throw new Error("OpenAI retornou resposta vazia.");
  }

  return extractJsonBlock<T>(raw);
}

function buildTaxonomyPrompt(options: CliOptions): string {
  return [
    "Voce e um planejador de catalogo educacional para uma plataforma de cursos gerados por IA.",
    `Idioma dos nomes: ${options.language}.`,
    "Retorne apenas JSON valido.",
    "Formato obrigatorio:",
    "{",
    '  "mainCategories": [',
    "    {",
    '      "name": "string",',
    '      "subcategories": [{ "name": "string" }]',
    "    }",
    "  ]",
    "}",
    `Quantidade de categorias principais: ${options.mainCategories}.`,
    `Quantidade de subcategorias por categoria principal: ${options.subcategoriesPerMain}.`,
    "Regras:",
    "- Evitar duplicidades semanticas.",
    "- Focar em temas amplos com alta demanda de mercado.",
    "- Cada subcategoria precisa ser claramente distinta.",
    "- Nao incluir numeracao nos nomes.",
    "- Nao incluir markdown.",
    "- Retornar exatamente as quantidades solicitadas."
  ].join("\n");
}

function buildSuggestionsPrompt(input: {
  options: CliOptions;
  mainCategory: string;
  subcategory: string;
}): string {
  return [
    "Voce e um planejador de conteudo para um catalogo de cursos.",
    "Seu objetivo e sugerir cursos para alimentar uma fila de geracao automatica.",
    `Idioma: ${input.options.language}.`,
    `Nivel dos cursos: ${input.options.level}.`,
    `Categoria principal: ${input.mainCategory}.`,
    `Subcategoria: ${input.subcategory}.`,
    `Quantidade de cursos: ${input.options.coursesPerSubcategory}.`,
    "Retorne apenas JSON valido no formato:",
    "{",
    '  "suggestions": [',
    "    {",
    '      "title": "string",',
    '      "subtitle": "string",',
    '      "userPrompt": "string",',
    '      "coverPromptSuggestion": "string",',
    '      "marketSignal": "string"',
    "    }",
    "  ]",
    "}",
    "Regras:",
    "- Titulos objetivos e comerciais.",
    "- subtitle curta (1 frase) explicando proposta do curso.",
    "- userPrompt deve estar pronto para enviar no endpoint de criacao de curso.",
    "- coverPromptSuggestion descreve visual principal de capa (sem texto na imagem).",
    "- marketSignal resume em 1 frase o motivo de demanda.",
    "- Evite cursos duplicados dentro da lista.",
    "- Retorne exatamente a quantidade solicitada."
  ].join("\n");
}

async function upsertCategoryTree(input: {
  mainName: string;
  subNames: string[];
  dryRun: boolean;
}): Promise<Array<{ id: string; mainName: string; subName: string }>> {
  const mainName = normalizeText(input.mainName);
  const mainBaseSlug = toSlug(mainName);
  const mainPath = mainBaseSlug;

  if (input.dryRun) {
    return input.subNames.map((subName) => ({
      id: `dry:${mainPath}/${toSlug(subName)}`,
      mainName,
      subName: normalizeText(subName)
    }));
  }

  const mainCategory = await prisma.category.upsert({
    where: { path: mainPath },
    create: {
      name: mainName,
      slug: mainBaseSlug,
      depth: 1,
      path: mainPath
    },
    update: {
      name: mainName,
      slug: mainBaseSlug,
      depth: 1,
      parentId: null
    },
    select: { id: true, slug: true, path: true }
  });

  const leafs: Array<{ id: string; mainName: string; subName: string }> = [];
  const usedSubPaths = new Set<string>();

  for (const rawSubName of input.subNames) {
    const subName = normalizeText(rawSubName);
    if (!subName) continue;

    let subBase = toSlug(subName);
    let subPath = `${mainCategory.path}/${subBase}`;
    let attempt = 1;

    while (usedSubPaths.has(subPath)) {
      attempt += 1;
      subBase = `${toSlug(subName)}-${attempt}`;
      subPath = `${mainCategory.path}/${subBase}`;
    }

    usedSubPaths.add(subPath);

    const subSlug = `${mainCategory.slug}-${subBase}`;
    const subCategory = await prisma.category.upsert({
      where: { path: subPath },
      create: {
        name: subName,
        slug: subSlug,
        depth: 2,
        path: subPath,
        parentId: mainCategory.id
      },
      update: {
        name: subName,
        slug: subSlug,
        depth: 2,
        parentId: mainCategory.id
      },
      select: { id: true }
    });

    leafs.push({
      id: subCategory.id,
      mainName,
      subName
    });
  }

  return leafs;
}

async function createSeedItem(input: {
  roundKey: string;
  categoryId: string;
  language: "pt" | "en" | "es";
  level: "basic" | "medium" | "advanced";
  rank: number;
  sourceModel: string;
  mainCategory: string;
  subcategory: string;
  suggestion: SuggestionsResponse["suggestions"][number];
  dryRun: boolean;
}): Promise<"created" | "duplicate"> {
  const title = normalizeText(input.suggestion.title);
  if (!title) return "duplicate";

  const subtitle = normalizeText(input.suggestion.subtitle || "");
  const userPromptRaw = normalizeText(input.suggestion.userPrompt || "");

  const fallbackPrompt =
    input.language === "en"
      ? `I would like a ${input.level} course about ${title}.`
      : input.language === "es"
        ? `Me gustaria un curso ${input.level} sobre ${title}.`
        : `Eu gostaria de um curso ${input.level} sobre ${title}.`;

  const prompt = userPromptRaw || fallbackPrompt;
  const titleNormalized = normalizeTitle(title);
  const promptHash = sha256(prompt.toLowerCase());

  if (input.dryRun) return "created";

  try {
    await prisma.catalogSeedItem.create({
      data: {
        roundKey: input.roundKey,
        categoryId: input.categoryId,
        title,
        titleNormalized,
        prompt,
        promptHash,
        language: input.language,
        level: input.level,
        scope: "small",
        rank: input.rank,
        sourceModel: input.sourceModel,
        status: "pending",
        metadata: {
          subtitle,
          coverPromptSuggestion: normalizeText(input.suggestion.coverPromptSuggestion || ""),
          marketSignal: normalizeText(input.suggestion.marketSignal || ""),
          mainCategory: input.mainCategory,
          subcategory: input.subcategory
        }
      }
    });

    return "created";
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "duplicate";
    }

    throw error;
  }
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));

  const taxonomy = await callOpenAIJson<TaxonomyResponse>({
    model: options.model,
    stage: "CATALOG_TOOL_TAXONOMY",
    prompt: buildTaxonomyPrompt(options)
  });

  const categories = Array.isArray(taxonomy.mainCategories) ? taxonomy.mainCategories : [];
  if (!categories.length) {
    throw new Error("Modelo retornou taxonomia vazia.");
  }

  let mainCategoriesProcessed = 0;
  let subcategoriesProcessed = 0;
  let suggestionsRequested = 0;
  let seedItemsCreated = 0;
  let seedItemsDuplicate = 0;

  for (const main of categories.slice(0, options.mainCategories)) {
    const mainName = normalizeText(main.name);
    if (!mainName) continue;

    const subNames = Array.from(
      new Set(
        (main.subcategories ?? [])
          .map((sub) => normalizeText(sub?.name || ""))
          .filter(Boolean)
      )
    ).slice(0, options.subcategoriesPerMain);

    if (!subNames.length) continue;

    const leafCategories = await upsertCategoryTree({
      mainName,
      subNames,
      dryRun: options.dryRun
    });

    mainCategoriesProcessed += 1;
    subcategoriesProcessed += leafCategories.length;

    for (const leaf of leafCategories) {
      const suggestions = await callOpenAIJson<SuggestionsResponse>({
        model: options.model,
        stage: "CATALOG_TOOL_SUGGESTIONS",
        prompt: buildSuggestionsPrompt({
          options,
          mainCategory: leaf.mainName,
          subcategory: leaf.subName
        })
      });

      const list = Array.isArray(suggestions.suggestions) ? suggestions.suggestions : [];
      suggestionsRequested += 1;

      for (const [index, suggestion] of list.slice(0, options.coursesPerSubcategory).entries()) {
        const result = await createSeedItem({
          roundKey: options.roundKey,
          categoryId: leaf.id,
          language: options.language,
          level: options.level,
          rank: index + 1,
          sourceModel: options.model,
          mainCategory: leaf.mainName,
          subcategory: leaf.subName,
          suggestion,
          dryRun: options.dryRun
        });

        if (result === "created") seedItemsCreated += 1;
        else seedItemsDuplicate += 1;
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        roundKey: options.roundKey,
        model: options.model,
        dryRun: options.dryRun,
        requestedShape: {
          mainCategories: options.mainCategories,
          subcategoriesPerMain: options.subcategoriesPerMain,
          coursesPerSubcategory: options.coursesPerSubcategory
        },
        processed: {
          mainCategories: mainCategoriesProcessed,
          subcategories: subcategoriesProcessed,
          suggestionCalls: suggestionsRequested
        },
        seedItems: {
          created: seedItemsCreated,
          duplicate: seedItemsDuplicate,
          expectedApprox: options.mainCategories * options.subcategoriesPerMain * options.coursesPerSubcategory
        }
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[catalog-tool.generate-round] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
