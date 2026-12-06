export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');

export interface UploadObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StorageService {
  uploadPrivateObject(input: UploadObjectInput): Promise<{ key: string }>;
  getSignedUrl(key: string, ttlSeconds?: number): Promise<string>;
  deleteObject(key: string): Promise<void>;
}
