export type AssetUploadInput = {
  keyHint: string;
  bytes: Uint8Array;
  mimeType: string;
};

export type AssetUploadOutput = {
  storageKey: string;
  url: string;
};

export interface AssetStoragePort {
  uploadImage(input: AssetUploadInput): Promise<AssetUploadOutput>;
}
