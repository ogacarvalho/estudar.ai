import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type {
  AssetStoragePort,
  AssetUploadInput,
  AssetUploadOutput
} from "@/modules/learning/application/ports/asset-storage.port";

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

export class LocalAssetStorage implements AssetStoragePort {
  private readonly publicDir = path.join(process.cwd(), "public", "generated-assets");

  async uploadImage(input: AssetUploadInput): Promise<AssetUploadOutput> {
    await mkdir(this.publicDir, { recursive: true });
    const ext = extensionFromMime(input.mimeType);
    const fileName = `${input.keyHint}-${randomUUID().slice(0, 8)}.${ext}`;
    const absolutePath = path.join(this.publicDir, fileName);
    await writeFile(absolutePath, Buffer.from(input.bytes));

    return {
      storageKey: `generated-assets/${fileName}`,
      url: `/generated-assets/${fileName}`,
      mimeType: input.mimeType,
      sizeBytes: input.bytes.byteLength,
      checksum: createHash("sha256").update(input.bytes).digest("hex")
    };
  }
}
