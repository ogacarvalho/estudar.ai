import type { AssetStoragePort } from "@/modules/learning/application/ports/asset-storage.port";
import { LocalAssetStorage } from "@/modules/learning/infrastructure/storage/local-asset-storage";
import { S3AssetStorage } from "@/modules/learning/infrastructure/storage/s3-asset-storage";

export function createAssetStorage(): AssetStoragePort {
  const provider = String(process.env.ASSET_STORAGE_PROVIDER || "local").trim().toLowerCase();

  if (provider === "s3") {
    return new S3AssetStorage();
  }

  return new LocalAssetStorage();
}
