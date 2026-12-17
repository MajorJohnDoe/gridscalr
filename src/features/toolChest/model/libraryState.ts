import { normalizeSha256 } from "../../../model/assets";
import type { ContentResource, ToolSet } from "../../../model/types";
import type {
  LibraryCommitRequest,
  LibraryErrorCode,
  LibraryLoadData,
  LibraryStorageKind,
  ThumbnailRecord,
} from "./libraryPort";

/**
 * Pure in-memory snapshot transitions for the computer Tool Chest library.
 * The IO controller owns the async repository and persistence queue; these
 * functions keep snapshot updates deterministic and testable without a
 * database (ADR 0019).
 */

export interface LibrarySnapshot {
  sets: ToolSet[];
  resources: ContentResource[];
  storage: LibraryStorageKind;
  initialized: boolean;
  migrated: boolean;
  droppedSets: number;
  lastError: LibraryErrorCode | null;
  /** Monotonic local write counter; compared with persistedRevision for dirty state. */
  writeRevision: number;
  persistedRevision: number;
}

export function createLibrarySnapshot(): LibrarySnapshot {
  return {
    sets: [],
    resources: [],
    storage: "unavailable",
    initialized: false,
    migrated: false,
    droppedSets: 0,
    lastError: null,
    writeRevision: 0,
    persistedRevision: 0,
  };
}

export function applyLibraryLoad(snapshot: LibrarySnapshot, data: LibraryLoadData): void {
  snapshot.sets = structuredClone(data.sets);
  snapshot.resources = structuredClone(data.resources);
  snapshot.storage = data.storage;
  snapshot.initialized = true;
  snapshot.migrated = data.migrated;
  snapshot.droppedSets = Math.max(0, data.droppedSets);
  snapshot.lastError = null;
}

/** Replaces sets and bumps the local write revision; callers persist the commit. */
export function applySnapshotSets(snapshot: LibrarySnapshot, sets: readonly ToolSet[]): void {
  snapshot.sets = structuredClone([...sets]);
  snapshot.writeRevision += 1;
}

/** Replaces the stored resource snapshot and bumps the write revision. */
export function applySnapshotResources(
  snapshot: LibrarySnapshot,
  resources: readonly ContentResource[],
): void {
  const byHash = new Map<string, ContentResource>();
  for (const resource of resources) {
    const key = normalizeSha256(resource.sha256);
    if (key && !byHash.has(key)) byHash.set(key, structuredClone(resource));
  }
  snapshot.resources = [...byHash.values()];
  snapshot.writeRevision += 1;
}

/** Adds missing content-addressed resources; existing hashes are kept once. */
export function mergeSnapshotResources(
  snapshot: LibrarySnapshot,
  resources: readonly ContentResource[],
): ContentResource[] {
  const seen = new Set(
    snapshot.resources.map((resource) => normalizeSha256(resource.sha256)).filter(Boolean),
  );
  const added: ContentResource[] = [];
  for (const resource of resources) {
    const key = normalizeSha256(resource.sha256);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const copy = structuredClone(resource);
    snapshot.resources.push(copy);
    added.push(copy);
  }
  if (added.length) snapshot.writeRevision += 1;
  return added;
}

/** Removes resources by hash and returns the hashes actually removed. */
export function removeSnapshotResources(
  snapshot: LibrarySnapshot,
  hashes: readonly string[],
): string[] {
  const wanted = new Set(hashes.map((hash) => normalizeSha256(hash)).filter(Boolean));
  if (!wanted.size) return [];
  const removed: string[] = [];
  snapshot.resources = snapshot.resources.filter((resource) => {
    const key = normalizeSha256(resource.sha256);
    if (key && wanted.has(key)) {
      removed.push(key);
      return false;
    }
    return true;
  });
  if (removed.length) snapshot.writeRevision += 1;
  return removed;
}

/**
 * Applies a local commit to the snapshot. The caller validates limits before
 * calling; an over-limit snapshot is rejected here as a final guard.
 */
export function applyLibraryCommitToSnapshot(
  snapshot: LibrarySnapshot,
  request: LibraryCommitRequest,
  maxSets: number,
): { ok: true } | { ok: false; reason: LibraryErrorCode } {
  if (request.sets.length > maxSets) return { ok: false, reason: "limit" };
  snapshot.sets = structuredClone([...request.sets]);
  const resources = request.resources ?? [];
  const remove = new Set(request.removeResourceHashes ?? []);
  const byHash = new Map<string, ContentResource>();
  for (const resource of snapshot.resources) {
    const key = normalizeSha256(resource.sha256);
    if (key && !remove.has(key)) byHash.set(key, resource);
  }
  for (const resource of resources) {
    const key = normalizeSha256(resource.sha256);
    if (key) byHash.set(key, structuredClone(resource));
  }
  snapshot.resources = [...byHash.values()];
  snapshot.writeRevision += 1;
  return { ok: true };
}

export function markLibraryPersisted(snapshot: LibrarySnapshot): void {
  snapshot.persistedRevision = snapshot.writeRevision;
  snapshot.lastError = null;
}

export function recordLibraryError(snapshot: LibrarySnapshot, reason: LibraryErrorCode): void {
  snapshot.lastError = reason;
}

export function markLibraryUnavailable(
  snapshot: LibrarySnapshot,
  storage: LibraryStorageKind,
  reason: LibraryErrorCode,
): void {
  snapshot.storage = storage;
  snapshot.initialized = true;
  snapshot.lastError = reason;
}

/** Maps thrown storage exceptions to deterministic codes, never internal prose. */
export function resolveStorageFailure(error: unknown): LibraryErrorCode {
  if (typeof error === "object" && error !== null) {
    const name = (error as { name?: unknown }).name;
    const message = (error as { message?: unknown }).message;
    const text =
      `${typeof name === "string" ? name : ""} ${typeof message === "string" ? message : ""}`.toLowerCase();
    if (text.includes("quota") || text.includes("disk full") || text.includes("storage full")) {
      return "quota";
    }
    if (text.includes("blocked")) return "unavailable";
    if (text.includes("abort")) return "storage";
  }
  return "storage";
}

/** Snapshot view for UI code that reads synchronously. */
export function snapshotView(snapshot: LibrarySnapshot): {
  sets: ToolSet[];
  resources: ContentResource[];
  storage: LibraryStorageKind;
  initialized: boolean;
  migrated: boolean;
  droppedSets: number;
  lastError: LibraryErrorCode | null;
  dirty: boolean;
} {
  return {
    sets: snapshot.sets,
    resources: snapshot.resources,
    storage: snapshot.storage,
    initialized: snapshot.initialized,
    migrated: snapshot.migrated,
    droppedSets: snapshot.droppedSets,
    lastError: snapshot.lastError,
    dirty: snapshot.writeRevision !== snapshot.persistedRevision,
  };
}

export type { ThumbnailRecord };
