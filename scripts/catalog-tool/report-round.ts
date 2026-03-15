import { prisma } from "../../src/shared/infra/prisma/client";

function parseOptions(argv: string[]): { roundKey: string } {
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

  return { roundKey };
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));

  const [countsByStatus, total, byCategory, queuedWithVariant, generatedWithCurrentVersion] = await Promise.all([
    prisma.catalogSeedItem.groupBy({
      by: ["status"],
      where: { roundKey: options.roundKey },
      _count: { status: true }
    }),
    prisma.catalogSeedItem.count({ where: { roundKey: options.roundKey } }),
    prisma.catalogSeedItem.groupBy({
      by: ["categoryId"],
      where: { roundKey: options.roundKey },
      _count: { categoryId: true }
    }),
    prisma.catalogSeedItem.count({
      where: {
        roundKey: options.roundKey,
        status: "queued",
        courseVariantId: { not: null }
      }
    }),
    prisma.catalogSeedItem.count({
      where: {
        roundKey: options.roundKey,
        courseVariantId: { not: null },
        courseVariant: {
          currentVersion: {
            is: {
              status: { in: ["partial", "published"] }
            }
          }
        }
      }
    })
  ]);

  const topFailed = await prisma.catalogSeedItem.findMany({
    where: {
      roundKey: options.roundKey,
      status: "failed"
    },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      failureReason: true,
      updatedAt: true
    }
  });

  const categories = await prisma.category.findMany({
    where: {
      id: {
        in: byCategory.map((item) => item.categoryId)
      }
    },
    select: { id: true, path: true, name: true }
  });

  const categoriesById = new Map(categories.map((item) => [item.id, item]));

  console.log(
    JSON.stringify(
      {
        roundKey: options.roundKey,
        total,
        countsByStatus: countsByStatus.reduce<Record<string, number>>((acc, item) => {
          acc[item.status] = item._count.status;
          return acc;
        }, {}),
        queuedWithVariant,
        generatedWithCurrentVersion,
        coverage: {
          categories: byCategory.length,
          avgItemsPerCategory: byCategory.length ? Number((total / byCategory.length).toFixed(2)) : 0
        },
        byCategory: byCategory
          .map((item) => ({
            categoryId: item.categoryId,
            categoryPath: categoriesById.get(item.categoryId)?.path || "unknown",
            categoryName: categoriesById.get(item.categoryId)?.name || "unknown",
            count: item._count.categoryId
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 50),
        topFailed
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[catalog-tool.report-round] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
