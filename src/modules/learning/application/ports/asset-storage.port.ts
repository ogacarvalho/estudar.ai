export type AssetUploadInput = {
  keyHint: string;
  bytes: Uint8Array;
  mimeType: string;
};

export type AssetUploadOutput = {
  storageKey: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
};

export interface AssetStoragePort {
  uploadImage(input: AssetUploadInput): Promise<AssetUploadOutput>;
}
