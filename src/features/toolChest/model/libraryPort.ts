import type { ContentResource, ToolSet } from "../../../model/types";

/**
 * Narrow repository port for the computer Tool Chest library (ADR 0019). The
 * feature model and UI depend on this seam only, so a future storage backend
 * can replace IndexedDB without changing the model, UI or flows.
 */

export type LibraryStorageKind = "indexeddb" | "localstorage" | "unavailable";

export type LibraryErrorCode =
  | "limit"
  | "storage"
  | "quota"
  | "unavailable"
  | "pending"
  | "setBudget"
  | "storeBudget"
  | "missingResource"
  | "corrupt";

export interface LibraryLoadData {
  sets: ToolSet[];
  resources: ContentResource[];
  /** Sets beyond the fixed 100-set library limit that were not loaded. */
  droppedSets: number;
  /** True when legacy localStorage sets were migrated into this repository. */
  migrated: boolean;
  storage: LibraryStorageKind;
}

export interface LibraryCommitRequest {
  sets: readonly ToolSet[];
  /** Resources to store (content-addressed, written by hash). */
  resources?: readonly ContentResource[];
  /** Resource hashes to delete in the same transaction (GC). */
  removeResourceHashes?: readonly string[];
}

export type LibraryCommitResult = { ok: true } | { ok: false; reason: LibraryErrorCode };

export interface ToolLibraryRepository {
  kind(): LibraryStorageKind;
  load(): Promise<LibraryLoadData>;
  commit(request: LibraryCommitRequest): Promise<LibraryCommitResult>;
  removeResources(hashes: readonly string[]): Promise<LibraryCommitResult>;
}

/** Evictable thumbnail cache record; never a source of truth. */
export interface ThumbnailRecord {
  assetHash: string;
  dataUrl: string;
  byteSize: number;
  lastUsedAt: string;
  useSeq: number;
  /** Raw SVG renderer version; a missing or mismatched value is a cache miss. */
  renderer?: string;
}

/** Thumbnail cache operations; an unavailable cache degrades to empty reads. */
export interface ThumbnailCachePort {
  get(assetHash: string): Promise<ThumbnailRecord | null>;
  put(record: ThumbnailRecord): Promise<{ ok: true } | { ok: false; reason: LibraryErrorCode }>;
  list(): Promise<ThumbnailRecord[]>;
  remove(assetHashes: readonly string[]): Promise<LibraryCommitResult>;
}
