import {
  clearLegacyLocalToolSets,
  readLegacyLocalToolSets,
  writeLegacyFallbackSnapshot,
} from "../../../io/toolChestLibrary";
import { LOCAL_LIBRARY_MAX_SETS } from "../../../model/assets";
import type { ContentResource, ToolSet } from "../../../model/types";
import { normalizeToolSets } from "../../../io/projectFile/toolChest";
import type {
  LibraryCommitRequest,
  LibraryCommitResult,
  LibraryErrorCode,
  LibraryLoadData,
  LibraryStorageKind,
  ToolLibraryRepository,
} from "../model/libraryPort";
import {
  collectSetsAssetHashes,
  inspectSetResourceReferences,
  resourceReferenceFailure,
} from "../model/resources";
import { checkResourceBudgets } from "../model/storageBudget";
import { parseContentResource } from "./resourceHash";
import {
  ASSETS_STORE,
  META_STORE,
  SETS_STORE,
  THUMBNAILS_STORE,
  ToolLibraryDbError,
  closeToolLibraryDatabase,
  indexDbAvailable,
  openMigratedToolLibraryDatabase,
  runLibraryTransaction,
  toolLibraryErrorCode,
} from "./toolLibraryDb";

/**
 * Repository implementations for the computer Tool Chest library (ADR 0019):
 * IndexedDB (primary, content-addressed assets, transactional set+asset
 * writes), localStorage (documented fallback for resource-free sets) and an
 * unavailable repository when neither storage works. Every method maps
 * failures to deterministic library error codes.
 */

function failure(reason: LibraryErrorCode): LibraryCommitResult {
  return { ok: false, reason };
}

async function readAll<T>(store: IDBObjectStore): Promise<T[]> {
  return new Promise<T[]>((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(Array.isArray(request.result) ? (request.result as T[]) : []);
    request.onerror = () => reject(new ToolLibraryDbError(toolLibraryErrorCode(request.error)));
  });
}

export class IndexedDbToolLibraryRepository implements ToolLibraryRepository {
  kind(): LibraryStorageKind {
    return "indexeddb";
  }

  async load(): Promise<LibraryLoadData> {
    const opened = await openMigratedToolLibraryDatabase();
    try {
      const rawSets = await runLibraryTransaction(
        opened.database,
        SETS_STORE,
        "readonly",
        (transaction) => readAll<unknown>(transaction.objectStore(SETS_STORE)),
      );
      const rawAssets = await runLibraryTransaction(
        opened.database,
        ASSETS_STORE,
        "readonly",
        (transaction) => readAll<unknown>(transaction.objectStore(ASSETS_STORE)),
      );
      const normalized = normalizeToolSets(rawSets);
      const sets = normalized.slice(0, LOCAL_LIBRARY_MAX_SETS);
      const droppedSets = Math.max(
        opened.dropped,
        Math.max(0, normalized.length - LOCAL_LIBRARY_MAX_SETS),
      );
      const resources: ContentResource[] = [];
      for (const entry of rawAssets) {
        const resource = parseContentResource(entry);
        if (resource) resources.push(resource);
      }
      return {
        sets,
        resources,
        droppedSets,
        migrated: opened.migrated,
        storage: "indexeddb",
      };
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }

  async commit(request: LibraryCommitRequest): Promise<LibraryCommitResult> {
    if (request.sets.length > LOCAL_LIBRARY_MAX_SETS) return failure("limit");
    const incomingResources: ContentResource[] = [];
    for (const resource of request.resources ?? []) {
      const parsed = parseContentResource(resource);
      if (!parsed) return failure("corrupt");
      incomingResources.push(parsed);
    }
    const removeHashes = new Set(request.removeResourceHashes ?? []);
    let opened;
    try {
      opened = await openMigratedToolLibraryDatabase();
    } catch (error) {
      return failure(toolLibraryErrorCode(error));
    }
    try {
      const existingRaw = await runLibraryTransaction(
        opened.database,
        ASSETS_STORE,
        "readonly",
        (transaction) => readAll<unknown>(transaction.objectStore(ASSETS_STORE)),
      );
      const merged = new Map<string, ContentResource>();
      for (const entry of existingRaw) {
        const resource = parseContentResource(entry);
        if (resource && !removeHashes.has(resource.sha256)) merged.set(resource.sha256, resource);
      }
      for (const resource of incomingResources) merged.set(resource.sha256, resource);
      const allResources = [...merged.values()];
      const referenceFailure = resourceReferenceFailure(request.sets, allResources);
      if (referenceFailure) return failure(referenceFailure);
      const violation = checkResourceBudgets(request.sets, allResources);
      if (violation) return failure(violation.code);
      await runLibraryTransaction(
        opened.database,
        [SETS_STORE, ASSETS_STORE, THUMBNAILS_STORE, META_STORE],
        "readwrite",
        (transaction) => {
          const setsStore = transaction.objectStore(SETS_STORE);
          setsStore.clear();
          for (const set of request.sets) setsStore.put(set);
          const assetsStore = transaction.objectStore(ASSETS_STORE);
          for (const resource of incomingResources) assetsStore.put(resource);
          for (const hash of removeHashes) assetsStore.delete(hash);
          const thumbnails = transaction.objectStore(THUMBNAILS_STORE);
          for (const hash of removeHashes) thumbnails.delete(hash);
          transaction.objectStore(META_STORE).put({ key: "legacyMigrated", value: true });
        },
      );
      return { ok: true };
    } catch (error) {
      return failure(toolLibraryErrorCode(error));
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }

  async removeResources(hashes: readonly string[]): Promise<LibraryCommitResult> {
    if (!hashes.length) return { ok: true };
    let opened;
    try {
      opened = await openMigratedToolLibraryDatabase();
    } catch (error) {
      return failure(toolLibraryErrorCode(error));
    }
    try {
      await runLibraryTransaction(
        opened.database,
        [ASSETS_STORE, THUMBNAILS_STORE],
        "readwrite",
        (transaction) => {
          const assetsStore = transaction.objectStore(ASSETS_STORE);
          const thumbnails = transaction.objectStore(THUMBNAILS_STORE);
          for (const hash of hashes) {
            assetsStore.delete(hash);
            thumbnails.delete(hash);
          }
        },
      );
      return { ok: true };
    } catch (error) {
      return failure(toolLibraryErrorCode(error));
    } finally {
      closeToolLibraryDatabase(opened.database);
    }
  }
}

export class LocalStorageToolLibraryRepository implements ToolLibraryRepository {
  kind(): LibraryStorageKind {
    return "localstorage";
  }

  async load(): Promise<LibraryLoadData> {
    const legacy = readLegacyLocalToolSets();
    return {
      sets: legacy.sets,
      resources: [],
      droppedSets: legacy.dropped,
      migrated: false,
      storage: "localstorage",
    };
  }

  async commit(request: LibraryCommitRequest): Promise<LibraryCommitResult> {
    if (request.sets.length > LOCAL_LIBRARY_MAX_SETS) return failure("limit");
    if (
      request.resources?.length ||
      collectSetsAssetHashes(request.sets).length ||
      inspectSetResourceReferences(request.sets).hasResourceReferences
    ) {
      // The localStorage fallback cannot store content-addressed resources;
      // refuse rather than write a set with dangling resources.
      return failure("unavailable");
    }
    const previousIds = readLegacyLocalToolSets().sets.map((set) => set.id);
    const nextIds = new Set(request.sets.map((set) => set.id));
    const result = writeLegacyFallbackSnapshot(
      request.sets,
      previousIds.filter((id) => !nextIds.has(id)),
    );
    if (!result.ok) return failure(result.reason as LibraryErrorCode);
    return { ok: true };
  }

  async removeResources(_hashes: readonly string[]): Promise<LibraryCommitResult> {
    return { ok: true };
  }
}

export class UnavailableToolLibraryRepository implements ToolLibraryRepository {
  kind(): LibraryStorageKind {
    return "unavailable";
  }

  async load(): Promise<LibraryLoadData> {
    return {
      sets: [],
      resources: [],
      droppedSets: 0,
      migrated: false,
      storage: "unavailable",
    };
  }

  async commit(_request: LibraryCommitRequest): Promise<LibraryCommitResult> {
    return failure("unavailable");
  }

  async removeResources(_hashes: readonly string[]): Promise<LibraryCommitResult> {
    return failure("unavailable");
  }
}

function localStorageReachable(): boolean {
  try {
    return typeof globalThis.localStorage !== "undefined" && globalThis.localStorage !== null;
  } catch {
    return false;
  }
}

/** Picks the preferred repository without touching storage contents. */
export function selectToolLibraryRepository(): ToolLibraryRepository {
  if (indexDbAvailable()) return new IndexedDbToolLibraryRepository();
  if (localStorageReachable()) return new LocalStorageToolLibraryRepository();
  return new UnavailableToolLibraryRepository();
}

export function legacyFallbackRepository(): ToolLibraryRepository {
  return localStorageReachable()
    ? new LocalStorageToolLibraryRepository()
    : new UnavailableToolLibraryRepository();
}

/** Exposed for tests: clears legacy key helper. */
export function clearLegacyToolLibraryStorage(): void {
  clearLegacyLocalToolSets();
}

export type { ToolSet };
