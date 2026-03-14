import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  AssetStoragePort,
  AssetUploadInput,
  AssetUploadOutput
} from "@/modules/learning/application/ports/asset-storage.port";

function extensionFromMime(mimeType: string): string {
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
      url: `/generated-assets/${fileName}`
    };
  }
}
