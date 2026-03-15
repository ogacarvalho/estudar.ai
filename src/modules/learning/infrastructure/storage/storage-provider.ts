export type UnifiedStorageProvider = "local" | "r2" | "supabase" | "b2";

export function resolveAssetStorageProvider(): UnifiedStorageProvider {
  const provider = String(process.env.ASSET_STORAGE_PROVIDER || "local").trim().toLowerCase();
  if (provider === "local") return "local";

  const vendor = String(process.env.S3_STORAGE_VENDOR || "r2").trim().toLowerCase();
  if (vendor === "supabase") return "supabase";
  if (vendor === "b2") return "b2";
  return "r2";
}
