import { prisma } from "../src/shared/infra/prisma/client";

async function main(): Promise<void> {
  const totalAssets = await prisma.asset.count({
    where: { status: "succeeded" }
  });

  const withPublicUrl = await prisma.asset.count({
    where: {
      status: "succeeded",
      publicUrl: { not: null }
    }
  });

  const missingPublicUrl = await prisma.asset.findMany({
    where: {
      status: "succeeded",
      publicUrl: null
    },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      kind: true,
      storageProvider: true,
      path: true,
      createdAt: true
    }
  });

  const missingCount = totalAssets - withPublicUrl;

  console.log(
    JSON.stringify(
      {
        totalSucceededAssets: totalAssets,
        withPublicUrl,
        missingPublicUrl: missingCount,
        missingPercent: totalAssets === 0 ? 0 : Number(((missingCount / totalAssets) * 100).toFixed(2)),
        sampleMissing: missingPublicUrl
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[audit-unified-assets] erro: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
