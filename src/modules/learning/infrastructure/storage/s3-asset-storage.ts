import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash, randomUUID } from "node:crypto";
import type {
  AssetStoragePort,
  AssetUploadInput,
  AssetUploadOutput
} from "@/modules/learning/application/ports/asset-storage.port";

type Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  forcePathStyle: boolean;
};

function extensionFromMime(mimeType: string): string {
  if (mimeType.includes("audio/mpeg") || mimeType.includes("audio/mp3")) return "mp3";
  if (mimeType.includes("audio/wav")) return "wav";
  if (mimeType.includes("application/pdf")) return "pdf";
  if (mimeType.includes("application/epub+zip")) return "epub";
  if (mimeType.includes("jpeg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("gif")) return "gif";
  return "png";
}

function resolveConfig(): Config {
  const endpoint = String(process.env.S3_ENDPOINT || "").trim();
  const region = String(process.env.S3_REGION || "").trim() || "auto";
  const bucket = String(process.env.S3_BUCKET || "").trim();
  const accessKeyId = String(process.env.S3_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = String(process.env.S3_SECRET_ACCESS_KEY || "").trim();

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Configuracao S3 incompleta. Defina S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID e S3_SECRET_ACCESS_KEY."
    );
  }

  const publicBaseUrl = String(process.env.S3_PUBLIC_BASE_URL || "").trim() || undefined;
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "1";

  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
    forcePathStyle
  };
}

export class S3AssetStorage implements AssetStoragePort {
  private readonly config = resolveConfig();

  private readonly client = new S3Client({
    endpoint: this.config.endpoint,
    region: this.config.region,
    forcePathStyle: this.config.forcePathStyle,
    credentials: {
      accessKeyId: this.config.accessKeyId,
      secretAccessKey: this.config.secretAccessKey
    }
  });

  async uploadImage(input: AssetUploadInput): Promise<AssetUploadOutput> {
    const ext = extensionFromMime(input.mimeType);
    const fileName = `${input.keyHint}-${randomUUID().slice(0, 8)}.${ext}`;
    const storageKey = `generated-assets/${fileName}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: storageKey,
        Body: Buffer.from(input.bytes),
        ContentType: input.mimeType,
        CacheControl: "public, max-age=31536000, immutable"
      })
    );

    const url = this.resolvePublicUrl(storageKey);

    return {
      storageKey,
      url,
      mimeType: input.mimeType,
      sizeBytes: input.bytes.byteLength,
      checksum: createHash("sha256").update(input.bytes).digest("hex")
    };
  }

  private resolvePublicUrl(storageKey: string): string {
    if (this.config.publicBaseUrl) {
      return `${this.config.publicBaseUrl.replace(/\/$/, "")}/${storageKey}`;
    }

    const endpoint = this.config.endpoint.replace(/\/$/, "");
    if (this.config.forcePathStyle) {
      return `${endpoint}/${this.config.bucket}/${storageKey}`;
    }

    const withoutProtocol = endpoint.replace(/^https?:\/\//, "");
    return `https://${this.config.bucket}.${withoutProtocol}/${storageKey}`;
  }
}
