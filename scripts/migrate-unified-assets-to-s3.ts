import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/shared/infra/prisma/client";
import { resolveAssetStorageProvider, type UnifiedStorageProvider } from "../src/modules/learning/infrastructure/storage/storage-provider";

type CliOptions = {
  limit?: number;
  dryRun: boolean;
};

function parseCliOptions(argv: string[]): CliOptions {
  const options: CliOptions = { dryRun: false };

  for (const arg of argv) {
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg.startsWith("--limit=")) {
      const parsed = Number(arg.split("=")[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        options.limit = Math.floor(parsed);
      }
    }
  }

  return options;
}

function requiredEnv(name: string): string {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`Variavel obrigatoria ausente: ${name}`);
  }
  return value;
}

function buildS3Client(): {
  client: S3Client;
  bucket: string;
  endpoint: string;
  publicBaseUrl?: string;
  forcePathStyle: boolean;
} {
  const endpoint = requiredEnv("S3_ENDPOINT");
  const bucket = requiredEnv("S3_BUCKET");
  const accessKeyId = requiredEnv("S3_ACCESS_KEY_ID");
  const secretAccessKey = requiredEnv("S3_SECRET_ACCESS_KEY");
  const region = String(process.env.S3_REGION || "auto").trim() || "auto";
  const publicBaseUrl = String(process.env.S3_PUBLIC_BASE_URL || "").trim() || undefined;
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "1";

  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle,
    credentials: {
      accessKeyId,
      secretAccessKey
    }
  });

  return {
    client,
    bucket,
    endpoint,
    publicBaseUrl,
    forcePathStyle
  };
}

function resolvePublicUrl(input: {
  endpoint: string;
  bucket: string;
  key: string;
  publicBaseUrl?: string;
  forcePathStyle: boolean;
}): string {
  if (input.publicBaseUrl) {
    return `${input.publicBaseUrl.replace(/\/$/, "")}/${input.key}`;
  }

  if (input.forcePathStyle) {
    return `${input.endpoint.replace(/\/$/, "")}/${input.bucket}/${input.key}`;
  }

  const withoutProtocol = input.endpoint.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `https://${input.bucket}.${withoutProtocol}/${input.key}`;
}

async function sha256FileBuffer(buffer: Buffer): Promise<string> {
  return createHash("sha256").update(buffer).digest("hex");
}

async function main(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));
  const targetProvider: UnifiedStorageProvider = resolveAssetStorageProvider();

  if (targetProvider === "local") {
    throw new Error("ASSET_STORAGE_PROVIDER atual resolve para local. Defina ASSET_STORAGE_PROVIDER=s3 antes do cutover.");
  }

  const { client, bucket, endpoint, publicBaseUrl, forcePathStyle } = buildS3Client();

  const whereClause = {
    storageProvider: "local" as const,
    status: "succeeded" as const
  };

  const assets = await prisma.asset.findMany({
    where: whereClause,
    select: {
      id: true,
      path: true,
      mimeType: true,
      publicUrl: true,
      sizeBytes: true,
      checksum: true,
      storageProvider: true
    },
    orderBy: { createdAt: "asc" },
    take: options.limit
  });

  let uploaded = 0;
  let updated = 0;
  let skippedMissingFile = 0;
  let failed = 0;

  for (const asset of assets) {
    const storageKey = asset.path;
    const localAbsolutePath = path.join(process.cwd(), "public", storageKey);

    let fileBuffer: Buffer;
    try {
      fileBuffer = await fs.readFile(localAbsolutePath);
    } catch {
      skippedMissingFile += 1;
      continue;
    }

    const detectedSize = fileBuffer.byteLength;
    const detectedChecksum = await sha256FileBuffer(fileBuffer);
    const publicUrl = resolvePublicUrl({
      endpoint,
      bucket,
      key: storageKey,
      publicBaseUrl,
      forcePathStyle
    });

    try {
      if (!options.dryRun) {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: storageKey,
            Body: fileBuffer,
            ContentType: asset.mimeType || "application/octet-stream",
            CacheControl: "public, max-age=31536000, immutable"
          })
        );

        uploaded += 1;

        await prisma.asset.update({
          where: { id: asset.id },
          data: {
            storageProvider: targetProvider,
            publicUrl,
            sizeBytes: detectedSize,
            checksum: detectedChecksum,
            status: "succeeded"
          }
        });

        updated += 1;
      }
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[migrate-assets-to-s3] erro asset=${asset.id} key=${storageKey}: ${message}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: options.dryRun,
        targetProvider,
        totalLocalAssets: assets.length,
        uploaded,
        updated,
        skippedMissingFile,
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
    console.error(`[migrate-assets-to-s3] erro fatal: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
