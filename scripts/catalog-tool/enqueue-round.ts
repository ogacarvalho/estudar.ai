import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { prisma } from "../../src/shared/infra/prisma/client";

type CliOptions = {
  roundKey: string;
  limit: number;
  enqueueOutline: boolean;
  provider?: string;
  model?: string;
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

  return {
    roundKey,
    limit: parseIntArg(map.get("limit"), 3000, 1, 10000),
    enqueueOutline: parseBoolean(map.get("enqueue-outline"), true),
    provider: map.get("provider")?.trim() || undefined,
    model: map.get("model")?.trim() || undefined
  };
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function toSlug(value: string): string {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return base || "curso";
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function shortHash(value: string): string {
  return sha256(value).slice(0, 10);
}

function parseSubtitle(metadata: Prisma.JsonValue | null | undefined): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return "";

  const raw = (metadata as Record<string, unknown>).subtitle;
  if (typeof raw !== "string") return "";
  return normalizeText(raw);
}

function fallbackDescription(input: { language: "pt" | "en" | "es"; level: "basic" | "medium" | "advanced"; title: string }): string {
  if (input.language === "en") {
    return `AI-generated ${input.level} learning path about ${input.title}, focused on practical progression.`;
  }

  if (input.language === "es") {
    return `Ruta de aprendizaje ${input.level} sobre ${input.title}, generada por IA con foco practico.`;
  }

  return `Trilha ${input.level} sobre ${input.title}, gerada por IA com foco pratico e progressivo.`;
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));

  const seedItems = await prisma.catalogSeedItem.findMany({
    where: {
      roundKey: options.roundKey,
      status: "pending"
    },
    orderBy: [{ createdAt: "asc" }, { rank: "asc" }],
    take: options.limit
  });

  let queued = 0;
  let skippedDuplicate = 0;
  let existingJob = 0;
  let failed = 0;

  for (const seed of seedItems) {
    try {
      const title = normalizeText(seed.title);
      const familySlug = `${toSlug(seed.titleNormalized || title)}-${shortHash(`${seed.categoryId}:${seed.language}:${seed.level}`)}`;
      const description = parseSubtitle(seed.metadata) || fallbackDescription({
        language: seed.language,
        level: seed.level,
        title
      });

      await prisma.$transaction(async (tx) => {
        const family = await tx.courseFamily.upsert({
          where: { slug: familySlug },
          create: {
            slug: familySlug,
            status: "active",
            primaryCategoryId: seed.categoryId
          },
          update: {
            status: "active",
            primaryCategoryId: seed.categoryId
          },
          select: { id: true }
        });

        await tx.courseFamilyCategory.upsert({
          where: {
            familyId_categoryId: {
              familyId: family.id,
              categoryId: seed.categoryId
            }
          },
          create: {
            familyId: family.id,
            categoryId: seed.categoryId,
            isPrimary: true
          },
          update: {
            isPrimary: true
          }
        });

        const variant = await tx.courseVariant.upsert({
          where: {
            familyId_language_level: {
              familyId: family.id,
              language: seed.language,
              level: seed.level
            }
          },
          create: {
            familyId: family.id,
            language: seed.language,
            level: seed.level,
            title,
            description,
            status: "active"
          },
          update: {
            title,
            description,
            status: "active"
          },
          select: {
            id: true,
            currentVersionId: true
          }
        });

        const currentVersion = variant.currentVersionId
          ? await tx.courseVersion.findUnique({
              where: { id: variant.currentVersionId },
              select: { id: true, status: true, versionNumber: true }
            })
          : null;

        if (currentVersion && ["partial", "published"].includes(currentVersion.status)) {
          await tx.catalogSeedItem.update({
            where: { id: seed.id },
            data: {
              status: "skipped_duplicate",
              courseVariantId: variant.id,
              failureReason: "variant_already_generated"
            }
          });
          skippedDuplicate += 1;
          return;
        }

        const existingPrompt = await tx.generationPrompt.findFirst({
          where: {
            promptHash: seed.promptHash,
            language: seed.language,
            level: seed.level,
            categoryId: seed.categoryId,
            titleNormalized: seed.titleNormalized
          },
          orderBy: { createdAt: "desc" },
          select: { id: true }
        });

        const generationPromptId = existingPrompt
          ? existingPrompt.id
          : (
              await tx.generationPrompt.create({
                data: {
                  renderedPrompt: seed.prompt,
                  normalizedPrompt: seed.prompt.toLowerCase(),
                  promptHash: seed.promptHash,
                  titleNormalized: seed.titleNormalized,
                  language: seed.language,
                  level: seed.level,
                  categoryId: seed.categoryId
                },
                select: { id: true }
              })
            ).id;

        let targetVersionNumber: number;

        if (!currentVersion) {
          const maxVersion = await tx.courseVersion.aggregate({
            where: { variantId: variant.id },
            _max: { versionNumber: true }
          });

          const nextVersion = (maxVersion._max.versionNumber || 0) + 1;
          const draftVersion = await tx.courseVersion.create({
            data: {
              variantId: variant.id,
              versionNumber: nextVersion,
              sourcePromptId: generationPromptId,
              status: "draft",
              generationStage: "outline"
            },
            select: { id: true }
          });
          targetVersionNumber = nextVersion;

          await tx.courseVariant.update({
            where: { id: variant.id },
            data: { currentVersionId: draftVersion.id }
          });
        } else {
          await tx.courseVersion.update({
            where: { id: currentVersion.id },
            data: {
              sourcePromptId: generationPromptId,
              status: "draft",
              generationStage: "outline"
            }
          });
          targetVersionNumber = currentVersion.versionNumber;
        }

        if (options.enqueueOutline) {
          try {
            await tx.generationJob.create({
              data: {
                targetType: "course_variant",
                targetId: variant.id,
                stage: "outline",
                status: "pending",
                provider: options.provider,
                model: options.model,
                maxAttempts: 5,
                priority: 0,
                idempotencyKey: `outline:course_variant:${variant.id}:v${targetVersionNumber}`
              }
            });
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
              existingJob += 1;
            } else {
              throw error;
            }
          }
        }

        await tx.catalogSeedItem.update({
          where: { id: seed.id },
          data: {
            status: "queued",
            courseVariantId: variant.id,
            failureReason: null
          }
        });

        queued += 1;
      });
    } catch (error) {
      failed += 1;
      const reason = error instanceof Error ? error.message.slice(0, 500) : "unknown_error";

      await prisma.catalogSeedItem.update({
        where: { id: seed.id },
        data: {
          status: "failed",
          failureReason: reason
        }
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        roundKey: options.roundKey,
        scannedPending: seedItems.length,
        enqueueOutline: options.enqueueOutline,
        queued,
        skippedDuplicate,
        existingJob,
        failed
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[catalog-tool.enqueue-round] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
