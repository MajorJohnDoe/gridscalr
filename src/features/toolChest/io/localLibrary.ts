import {
  TOOL_CHEST_LIBRARY_KEY,
  TOOL_CHEST_LIBRARY_LIMIT,
  loadDisplayName as legacyLoadDisplayName,
  loadLocalToolSets as legacyLoadLocalToolSets,
  loadLocalToolSetsWithReport as legacyLoadLocalToolSetsWithReport,
  registerToolLibraryHost,
  saveDisplayName as legacySaveDisplayName,
  saveLocalToolSets as legacySaveLocalToolSets,
  writeLegacyLocalToolSets,
  type LocalLibraryLoadResult,
  type LocalLibrarySaveFailure,
  type LocalLibrarySaveResult,
  type ToolLibraryKeyValueStorage,
} from "../../../io/toolChestLibrary";
import type { ContentResource, ToolSet } from "../../../model/types";
import {
  applyLocalLibraryMutation,
  flushLocalLibrary,
  initializeLocalLibrary,
  localLibraryLastError,
  localLibraryResources,
  localLibrarySets,
  localLibrarySnapshotView,
  localLibraryStorageKind,
  onLocalLibraryChange,
  onLocalLibraryError,
  resetLocalLibraryForTests,
  type LocalLibraryMutation,
} from "./libraryController";
import { planResourceGc, type ResourceGcPlan } from "../model/resources";
import { selectThumbnailCache } from "./thumbnailCache";
import { budgetUsage } from "../model/storageBudget";
import {
  LOCAL_SET_RESOURCE_MAX_BYTES,
  LOCAL_TOOL_STORE_MAX_BYTES,
  THUMBNAIL_CACHE_MAX_BYTES,
} from "../../../model/assets";

export {
  TOOL_CHEST_LIBRARY_KEY,
  TOOL_CHEST_LIBRARY_LIMIT,
  initializeLocalLibrary,
  resetLocalLibraryForTests,
  flushLocalLibrary,
  localLibrarySnapshotView,
  localLibraryStorageKind,
  localLibraryLastError,
  onLocalLibraryChange,
  onLocalLibraryError,
};
export type {
  LocalLibraryLoadResult,
  LocalLibrarySaveFailure,
  LocalLibrarySaveResult,
  ToolLibraryKeyValueStorage,
};

/** Loads local sets through the schema 30/31 normalizer; corrupt data reads empty. */
export function loadLocalToolSets(
  storage?: ToolLibraryKeyValueStorage,
): ReturnType<typeof localLibrarySets> {
  if (storage) return legacyLoadLocalToolSets(storage);
  return localLibrarySets();
}

export function loadLocalToolSetsWithReport(
  storage?: ToolLibraryKeyValueStorage,
): LocalLibraryLoadResult {
  if (storage) return legacyLoadLocalToolSetsWithReport(storage);
  const view = localLibrarySnapshotView();
  return { sets: localLibrarySets(), dropped: view.droppedSets };
}

/** Persists the local sets through the active repository (synchronous in fallback). */
export function saveLocalToolSets(
  sets: readonly ToolSet[],
  storage?: ToolLibraryKeyValueStorage,
): LocalLibrarySaveResult {
  if (storage) return legacySaveLocalToolSets(sets, storage);
  return applyLocalLibraryMutation({ sets });
}

/** Applies a set + resource mutation in one write (import, GC, resource add). */
export function mutateLocalLibrary(mutation: LocalLibraryMutation): LocalLibrarySaveResult {
  return applyLocalLibraryMutation(mutation);
}

/** Content resources currently stored in the computer library (snapshot clone). */
export function getLocalLibraryResources(): ContentResource[] {
  return localLibraryResources();
}

/** Current resource layer of the in-memory library snapshot (for estimates). */
export function localLibrarySnapshotResources(): ContentResource[] {
  return localLibraryResources();
}

/** Deterministic GC plan against all local sets (does not delete anything). */
export function localResourceGcSummary(): ResourceGcPlan {
  const view = localLibrarySnapshotView();
  return planResourceGc({ sets: view.sets, resources: view.resources });
}

/**
 * Explicit confirmed cleanup: deletes only zero-referenced local resources
 * (and their thumbnails through the repository transaction). Referenced
 * resources and project assets are never touched.
 */
export async function cleanupUnusedLocalResources(): Promise<{
  ok: boolean;
  removedResources: number;
  removedBytes: number;
  reason?: LocalLibrarySaveFailure;
}> {
  const view = localLibrarySnapshotView();
  const thumbnails = await selectThumbnailCache().list();
  const plan = planResourceGc({ sets: view.sets, resources: view.resources, thumbnails });
  const removeHashes = [...new Set([...plan.unusedHashes, ...plan.unusedThumbnailHashes])];
  if (!removeHashes.length) {
    return { ok: true, removedResources: 0, removedBytes: 0 };
  }
  const result = applyLocalLibraryMutation({ removeResourceHashes: removeHashes });
  if (!result.ok) {
    return { ok: false, removedResources: 0, removedBytes: 0, reason: result.reason };
  }
  const persisted = await flushLocalLibrary();
  if (!persisted.ok) {
    return { ok: false, removedResources: 0, removedBytes: 0, reason: persisted.reason };
  }
  return {
    ok: true,
    removedResources: plan.unusedHashes.length,
    removedBytes: plan.unusedBytes,
  };
}

export interface LocalThumbnailStats {
  count: number;
  bytes: number;
  maxBytes: number;
}

/** Reads the evictable thumbnail cache totals; unavailable storage reads empty. */
export async function localThumbnailStats(): Promise<LocalThumbnailStats> {
  const records = await selectThumbnailCache().list();
  return {
    count: records.length,
    bytes: records.reduce((total, record) => total + Math.max(0, record.byteSize), 0),
    maxBytes: THUMBNAIL_CACHE_MAX_BYTES,
  };
}

/** Clears the evictable thumbnail cache without touching tools or resources. */
export async function clearLocalThumbnailCache(): Promise<{
  ok: boolean;
  removed: number;
}> {
  const cache = selectThumbnailCache();
  try {
    const records = await cache.list();
    if (!records.length) return { ok: true, removed: 0 };
    const result = await cache.remove(records.map((record) => record.assetHash));
    return result.ok ? { ok: true, removed: records.length } : { ok: false, removed: 0 };
  } catch {
    return { ok: false, removed: 0 };
  }
}

/** Budget report for the manager storage view. */
export function localStorageBudgetSummary() {
  const view = localLibrarySnapshotView();
  const resourceBytes = view.resources.reduce(
    (total, resource) => total + Math.max(0, resource.byteSize),
    0,
  );
  return {
    storage: view.storage,
    initialized: view.initialized,
    lastError: view.lastError,
    migrated: view.migrated,
    setCount: view.sets.length,
    resourceCount: view.resources.length,
    resourceBytes,
    resourceBudget: budgetUsage(resourceBytes, LOCAL_TOOL_STORE_MAX_BYTES),
    setResourceMaxBytes: LOCAL_SET_RESOURCE_MAX_BYTES,
    thumbnailMaxBytes: THUMBNAIL_CACHE_MAX_BYTES,
  };
}

/** The optional local display name for `{user}` tokens; empty means unset. */
export function loadDisplayName(storage?: ToolLibraryKeyValueStorage): string {
  return legacyLoadDisplayName(storage);
}

export function saveDisplayName(name: string, storage?: ToolLibraryKeyValueStorage): void {
  legacySaveDisplayName(name, storage);
}

// Register the live snapshot facade for the takeoff-template feature, which
// reads through the lower-layer io module to avoid a feature import cycle.
registerToolLibraryHost({
  loadLocalToolSets: (storage) => (storage ? legacyLoadLocalToolSets(storage) : localLibrarySets()),
  loadLocalToolSetsWithReport: (storage) => {
    if (storage) return legacyLoadLocalToolSetsWithReport(storage);
    return { sets: localLibrarySets(), dropped: localLibrarySnapshotView().droppedSets };
  },
  saveLocalToolSets: (sets, storage) =>
    storage ? writeLegacyLocalToolSets(sets, storage) : applyLocalLibraryMutation({ sets }),
});
