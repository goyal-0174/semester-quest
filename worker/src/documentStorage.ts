export type DocumentStorageMode = 'r2' | 'extracted_only'

export type StoredDocument = {
  mode: DocumentStorageMode
  storageKey: string | null
  originalRetained: boolean
}

export interface DocumentStorage {
  readonly mode: DocumentStorageMode
  put(key: string, bytes: Uint8Array, filename: string, ownerId: string, documentId: string): Promise<void>
  get(key: string): Promise<R2ObjectBody | null>
  delete(key: string): Promise<void>
}

class R2DocumentStorage implements DocumentStorage {
  readonly mode = 'r2' as const
  constructor(private readonly bucket: R2Bucket) {}

  async put(key: string, bytes: Uint8Array, filename: string, ownerId: string, documentId: string) {
    await this.bucket.put(key, bytes, {
      httpMetadata: { contentType: 'application/pdf', cacheControl: 'private, no-store' },
      customMetadata: { ownerId, documentId, originalFilename: filename },
    })
  }

  get(key: string) { return this.bucket.get(key) }
  delete(key: string) { return this.bucket.delete(key) }
}

class ExtractedOnlyStorage implements DocumentStorage {
  readonly mode = 'extracted_only' as const
  async put() {}
  async get() { return null }
  async delete() {}
}

export function createDocumentStorage(bucket: R2Bucket | undefined): DocumentStorage {
  return bucket ? new R2DocumentStorage(bucket) : new ExtractedOnlyStorage()
}

export function storedDocument(storage: DocumentStorage, key: string): StoredDocument {
  return storage.mode === 'r2'
    ? { mode: 'r2', storageKey: key, originalRetained: true }
    : { mode: 'extracted_only', storageKey: null, originalRetained: false }
}
