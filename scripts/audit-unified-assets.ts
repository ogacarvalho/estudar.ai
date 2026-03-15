import { prisma } from "../src/shared/infra/prisma/client";

async function main() {
  const totalSucceeded = await prisma.lessonAsset.count({
    where: { type: "image", status: "succeeded" }
  });

  const withUnified = await prisma.lessonAsset.count({
    where: { type: "image", status: "succeeded", unifiedAssetId: { not: null } }
  });

  const missingUnified = totalSucceeded - withUnified;

  const withMissingPublicUrl = await prisma.lessonAsset.count({
    where: {
      type: "image",
      status: "succeeded",
      unifiedAssetId: { not: null },
      unifiedAsset: {
        publicUrl: null
      }
    }
  });

  const sampleMissing = await prisma.lessonAsset.findMany({
    where: { type: "image", status: "succeeded", unifiedAssetId: null },
    select: {
      id: true,
      lessonNodeId: true,
      storageKey: true,
      url: true,
      updatedAt: true
    },
    orderBy: { updatedAt: "desc" },
    take: 10
  });

  console.log(
    JSON.stringify(
      {
        totalSucceeded,
        withUnified,
        missingUnified,
        withMissingPublicUrl,
        missingPercent: totalSucceeded === 0 ? 0 : Math.round((missingUnified / totalSucceeded) * 100),
        sampleMissing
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
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
