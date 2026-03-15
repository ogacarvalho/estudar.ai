import { createHash } from "node:crypto";
import { access, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/shared/infra/prisma/client";
import { resolveAssetStorageProvider } from "../src/modules/learning/infrastructure/storage/storage-provider";

function guessMimeFromPath(assetPath: string): string {
  const lower = assetPath.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".epub")) return "application/epub+zip";
  return "application/octet-stream";
}

function sha256(input: Uint8Array | string): string {
  const hash = createHash("sha256");
  hash.update(input);
  return hash.digest("hex");
}

async function readLocalAssetMeta(storageKey: string): Promise<{ sizeBytes: number; checksum: string } | null> {
  const absolutePath = path.join(process.cwd(), "public", storageKey);

  try {
    await access(absolutePath);
  } catch {
    return null;
  }

  try {
    const [stats, file] = await Promise.all([stat(absolutePath), readFile(absolutePath)]);
    return {
      sizeBytes: stats.size,
      checksum: sha256(file)
    };
  } catch {
    return null;
  }
}

async function main() {
  const provider = resolveAssetStorageProvider();

  const lessonAssets = await prisma.lessonAsset.findMany({
    where: {
      status: "succeeded",
      type: "image",
      storageKey: { not: null },
      url: { not: null }
    },
    orderBy: { updatedAt: "asc" }
  });

  let inserted = 0;
  let updated = 0;

  for (const legacy of lessonAssets) {
    const storageKey = legacy.storageKey;
    if (!storageKey) continue;

    const mimeType = guessMimeFromPath(storageKey);
    const localMeta = provider === "local" ? await readLocalAssetMeta(storageKey) : null;

    const sizeBytes = localMeta?.sizeBytes ?? 0;
    const checksum = localMeta?.checksum ?? sha256(`${storageKey}::${legacy.url || ""}`);

    const existing = await prisma.asset.findUnique({
      where: {
        storageProvider_path: {
          storageProvider: provider,
          path: storageKey
        }
      },
      select: { id: true }
    });

    const unified = await prisma.asset.upsert({
      where: {
        storageProvider_path: {
          storageProvider: provider,
          path: storageKey
        }
      },
      create: {
        kind: "cover",
        storageProvider: provider,
        path: storageKey,
        publicUrl: legacy.url,
        mimeType,
        sizeBytes,
        checksum,
        status: "succeeded"
      },
      update: {
        publicUrl: legacy.url,
        mimeType,
        sizeBytes,
        checksum,
        status: "succeeded"
      }
    });

    await prisma.lessonAsset.update({
      where: { id: legacy.id },
      data: { unifiedAssetId: unified.id }
    });

    if (existing) {
      updated += 1;
    } else {
      inserted += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        totalLegacyAssets: lessonAssets.length,
        inserted,
        updated,
        storageProvider: provider
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[backfill-assets] erro: ${message}`);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
