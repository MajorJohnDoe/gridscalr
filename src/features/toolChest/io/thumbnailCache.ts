import { THUMBNAIL_CACHE_MAX_BYTES, isSha256Hex } from "../../../model/assets";
import type {
  LibraryCommitResult,
  LibraryErrorCode,
  ThumbnailCachePort,
  ThumbnailRecord,
} from "../model/libraryPort";
import { planThumbnailEviction, planThumbnailPrune } from "../model/storageBudget";
import {
  THUMBNAILS_STORE,
  closeToolLibraryDatabase,
  indexDbAvailable,
  openMigratedToolLibraryDatabase,
  runLibraryTransaction,
  toolLibraryErrorCode,
} from "./toolLibraryDb";

/**
 * Evictable thumbnail cache in the `thumbnails` object store (ADR 0019). The
 * cache is always constrained by the 32 MiB LRU budget; a missing, blocked or
 * unavailable cache reads empty and never blocks a set or resource write.
 */

const UNAVAILABLE: LibraryCommitResult = { ok: false, reason: "unavailable" };

function parseThumbnail(value: unknown): ThumbnailRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Partial<ThumbnailRecord>;
  if (!isSha256Hex(raw.assetHash)) return null;
  if (typeof raw.dataUrl !== "string" || !raw.dataUrl) return null;
  if (
    typeof raw.byteSize !== "number" ||
    !Number.isFinite(raw.byteSize) ||
    raw.byteSize < 0 ||
    typeof raw.lastUsedAt !== "string" ||
    Number.isNaN(Date.parse(raw.lastUsedAt)) ||
    typeof raw.useSeq !== "number" ||
    !Number.isFinite(raw.useSeq)
  ) {
    return null;
  }
  if (
    raw.renderer !== undefined &&
    (typeof raw.renderer !== "string" || !raw.renderer || raw.renderer.length > 128)
  ) {
    return null;
  }
  return {
    assetHash: raw.assetHash,
    dataUrl: raw.dataUrl,
    byteSize: Math.round(raw.byteSize),
    lastUsedAt: raw.lastUsedAt,
    useSeq: raw.useSeq,
    ...(raw.renderer !== undefined ? { renderer: raw.renderer } : {}),
  };
}

function validIncoming(record: ThumbnailRecord): boolean {
  return parseThumbnail(record) !== null;
}

export class IndexedDbThumbnailCache implements ThumbnailCachePort {
  constructor(private readonly maxBytes: number = THUMBNAIL_CACHE_MAX_BYTES) {}

  async get(assetHash: string): Promise<ThumbnailRecord | null> {
    if (!isSha256Hex(assetHash) || !indexDbAvailable()) return null;
    let database: IDBDatabase | null = null;
    try {
      const opened = await openMigratedToolLibraryDatabase();
      database = opened.database;
      const raw = await runLibraryTransaction(database, THUMBNAILS_STORE, "readonly", (tx) => {
        return new Promise<unknown>((resolve, reject) => {
          const request = tx.objectStore(THUMBNAILS_STORE).get(assetHash);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(new Error("thumbnail-read"));
        });
      });
      return parseThumbnail(raw);
    } catch {
      return null;
    } finally {
      closeToolLibraryDatabase(database);
    }
  }

  async put(
    record: ThumbnailRecord,
  ): Promise<{ ok: true } | { ok: false; reason: LibraryErrorCode }> {
    if (!validIncoming(record)) return { ok: false, reason: "corrupt" };
    if (!indexDbAvailable()) return { ok: false, reason: "unavailable" };
    let opened;
    try {
      opened = await openMigratedToolLibraryDatabase();
    } catch (error) {
      return { ok: false, reason: toolLibraryErrorCode(error) };
    }
    try {
      const existing = await this.readAllFrom(opened.database);
      const plan = planThumbnailEviction(existing, record, this.maxBytes);
      if (!plan.accepted) return { ok: false, reason: "limit" };
      await runLibraryTransaction(opened.database, THUMBNAILS_STORE, "readwrite", (tx) => {
        const store = tx.objectStore(THUMBNAILS_STORE);
        for (const victim of plan.evict) store.delete(victim.assetHash);
        store.put(record);
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: toolLibraryErrorCode(error) };
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }

  async list(): Promise<ThumbnailRecord[]> {
    if (!indexDbAvailable()) return [];
    let opened;
    try {
      opened = await openMigratedToolLibraryDatabase();
    } catch {
      return [];
    }
    try {
      return await this.readAllFrom(opened.database);
    } catch {
      return [];
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }

  async prune(): Promise<{ ok: true; evicted: number } | { ok: false; reason: LibraryErrorCode }> {
    if (!indexDbAvailable()) return { ok: false, reason: "unavailable" };
    let opened;
    try {
      opened = await openMigratedToolLibraryDatabase();
    } catch (error) {
      return { ok: false, reason: toolLibraryErrorCode(error) };
    }
    try {
      const existing = await this.readAllFrom(opened.database);
      const plan = planThumbnailPrune(existing, this.maxBytes);
      if (plan.evict.length) {
        await runLibraryTransaction(opened.database, THUMBNAILS_STORE, "readwrite", (tx) => {
          const store = tx.objectStore(THUMBNAILS_STORE);
          for (const victim of plan.evict) store.delete(victim.assetHash);
        });
      }
      return { ok: true, evicted: plan.evict.length };
    } catch (error) {
      return { ok: false, reason: toolLibraryErrorCode(error) };
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }

  async remove(assetHashes: readonly string[]): Promise<LibraryCommitResult> {
    if (!assetHashes.length) return { ok: true };
    if (!indexDbAvailable()) return UNAVAILABLE;
    let opened;
    try {
      opened = await openMigratedToolLibraryDatabase();
    } catch (error) {
      return { ok: false, reason: toolLibraryErrorCode(error) };
    }
    try {
      await runLibraryTransaction(opened.database, THUMBNAILS_STORE, "readwrite", (tx) => {
        const store = tx.objectStore(THUMBNAILS_STORE);
        for (const hash of assetHashes) store.delete(hash);
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: toolLibraryErrorCode(error) };
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }

  private async readAllFrom(database: IDBDatabase): Promise<ThumbnailRecord[]> {
    const raw = await runLibraryTransaction(database, THUMBNAILS_STORE, "readonly", (tx) => {
      return new Promise<unknown[]>((resolve, reject) => {
        const request = tx.objectStore(THUMBNAILS_STORE).getAll();
        request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
        request.onerror = () => reject(new Error("thumbnail-list"));
      });
    });
    return raw.map(parseThumbnail).filter((record): record is ThumbnailRecord => record !== null);
  }
}

export class UnavailableThumbnailCache implements ThumbnailCachePort {
  async get(): Promise<ThumbnailRecord | null> {
    return null;
  }

  async put(): Promise<{ ok: true } | { ok: false; reason: LibraryErrorCode }> {
    return { ok: false, reason: "unavailable" };
  }

  async list(): Promise<ThumbnailRecord[]> {
    return [];
  }

  async remove(): Promise<LibraryCommitResult> {
    return { ok: false, reason: "unavailable" };
  }
}

export function selectThumbnailCache(): ThumbnailCachePort {
  return indexDbAvailable() ? new IndexedDbThumbnailCache() : new UnavailableThumbnailCache();
}
