import { prisma } from "../../src/shared/infra/prisma/client";

type CliOptions = {
  roundKey: string;
  userId: string;
  onlyReady: boolean;
  limit: number;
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

  const userId =
    map.get("user-id")?.trim() || process.env.LEGACY_FRONT_USER_ID || process.env.DEFAULT_CATALOG_USER_ID || "legacy-front-user";

  if (!userId) {
    throw new Error("userId invalido.");
  }

  return {
    roundKey,
    userId,
    onlyReady: parseBoolean(map.get("only-ready"), true),
    limit: parseIntArg(map.get("limit"), 10000, 1, 50000)
  };
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));

  const seedItems = await prisma.catalogSeedItem.findMany({
    where: {
      roundKey: options.roundKey,
      courseVariantId: { not: null }
    },
    select: {
      id: true,
      title: true,
      courseVariantId: true,
      courseVariant: {
        select: {
          id: true,
          status: true,
          currentVersion: {
            select: {
              status: true
            }
          }
        }
      }
    },
    orderBy: { createdAt: "asc" },
    take: options.limit
  });

  const candidates = seedItems.filter((item) => {
    if (!item.courseVariant?.id) return false;
    if (item.courseVariant.status !== "active") return false;

    if (!options.onlyReady) return true;

    const versionStatus = item.courseVariant.currentVersion?.status;
    return versionStatus === "partial" || versionStatus === "published";
  });

  let created = 0;
  let updated = 0;

  for (const item of candidates) {
    const enrollment = await prisma.userCourseEnrollment.upsert({
      where: {
        userId_courseVariantId: {
          userId: options.userId,
          courseVariantId: item.courseVariantId!
        }
      },
      create: {
        userId: options.userId,
        courseVariantId: item.courseVariantId!
      },
      update: {},
      select: { id: true, createdAt: true, updatedAt: true }
    });

    if (enrollment.createdAt.getTime() === enrollment.updatedAt.getTime()) created += 1;
    else updated += 1;
  }

  console.log(
    JSON.stringify(
      {
        roundKey: options.roundKey,
        userId: options.userId,
        onlyReady: options.onlyReady,
        scanned: seedItems.length,
        candidates: candidates.length,
        note:
          options.onlyReady && candidates.length === 0
            ? "Nenhum curso pronto (partial/published) ainda. Rode o worker para processar outlines."
            : null,
        enrollments: {
          created,
          alreadyExisted: updated
        },
        sample: candidates.slice(0, 5).map((item) => ({
          seedItemId: item.id,
          title: item.title,
          courseVariantId: item.courseVariantId,
          variantStatus: item.courseVariant?.status,
          currentVersionStatus: item.courseVariant?.currentVersion?.status || null
        }))
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[catalog-tool.subscribe-round] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
