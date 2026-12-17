import {
  clearLegacyFallbackMeta,
  clearLegacyLocalToolSets,
  readLegacyFallbackMeta,
  readLegacyLocalToolSets,
} from "../../../io/toolChestLibrary";
import { normalizeToolSets } from "../../../io/projectFile/toolChest";
import type { ToolSet } from "../../../model/types";
import type { LibraryErrorCode } from "../model/libraryPort";
import { resolveStorageFailure } from "../model/libraryState";
import { mergeLegacyToolSets } from "./legacyMerge";

/**
 * IndexedDB database for the computer Tool Chest library (ADR 0019): one
 * versioned database (`gridscalr-toolchest`, version 1) with sets, content-
 * addressed assets, evictable thumbnails and migration markers. The legacy
 * localStorage key (`gridscalr.toolChest.v1`) is read once and removed only
 * after the transactional migration completes.
 */

export const TOOL_LIBRARY_DB_NAME = "gridscalr-toolchest";
export const TOOL_LIBRARY_DB_VERSION = 1;
export const SETS_STORE = "sets";
export const ASSETS_STORE = "assets";
export const THUMBNAILS_STORE = "thumbnails";
export const META_STORE = "meta";

const LEGACY_MIGRATED_KEY = "legacyMigrated";

export class ToolLibraryDbError extends Error {
  readonly code: LibraryErrorCode;

  constructor(code: LibraryErrorCode, message: string = code) {
    super(message);
    this.name = "ToolLibraryDbError";
    this.code = code;
  }
}

export function indexDbAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

export function openToolLibraryDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!indexDbAvailable()) {
      reject(new ToolLibraryDbError("unavailable"));
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(TOOL_LIBRARY_DB_NAME, TOOL_LIBRARY_DB_VERSION);
    } catch (error) {
      reject(new ToolLibraryDbError(resolveStorageFailure(error)));
      return;
    }
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SETS_STORE)) {
        database.createObjectStore(SETS_STORE, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(ASSETS_STORE)) {
        database.createObjectStore(ASSETS_STORE, { keyPath: "sha256" });
      }
      if (!database.objectStoreNames.contains(THUMBNAILS_STORE)) {
        database.createObjectStore(THUMBNAILS_STORE, { keyPath: "assetHash" });
      }
      if (!database.objectStoreNames.contains(META_STORE)) {
        database.createObjectStore(META_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      const code = resolveStorageFailure(request.error);
      reject(new ToolLibraryDbError(code === "storage" ? "unavailable" : code));
    };
    request.onblocked = () => reject(new ToolLibraryDbError("unavailable", "blocked"));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new ToolLibraryDbError(resolveStorageFailure(request.error)));
  });
}

/** Wraps one transaction, rejecting with a deterministic library error code. */
export async function runLibraryTransaction<T>(
  database: IDBDatabase,
  stores: string | string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let transaction: IDBTransaction;
    try {
      transaction = database.transaction(stores, mode);
    } catch (error) {
      reject(new ToolLibraryDbError(resolveStorageFailure(error)));
      return;
    }
    let result: T;
    let workFailed: unknown = null;
    transaction.oncomplete = () => {
      if (workFailed) reject(new ToolLibraryDbError(resolveStorageFailure(workFailed)));
      else resolve(result);
    };
    transaction.onabort = () => {
      const error = transaction.error ?? workFailed;
      reject(new ToolLibraryDbError(resolveStorageFailure(error)));
    };
    transaction.onerror = () => {
      const error = transaction.error ?? workFailed;
      reject(new ToolLibraryDbError(resolveStorageFailure(error)));
    };
    Promise.resolve()
      .then(() => work(transaction))
      .then((value) => {
        result = value;
      })
      .catch((error) => {
        workFailed = error;
        try {
          transaction.abort();
        } catch {
          // Already aborted/complete; transaction handlers report the failure.
        }
      });
  });
}

export async function readMeta(database: IDBDatabase, key: string): Promise<unknown> {
  return runLibraryTransaction(database, META_STORE, "readonly", async (transaction) => {
    const row = await requestResult(
      transaction.objectStore(META_STORE).get(key) as IDBRequest<{ value?: unknown } | undefined>,
    );
    return row?.value;
  });
}

/**
 * Transactionally migrates the legacy schema 30 localStorage sets into an
 * empty database. Returns whether a migration happened. A failed write leaves
 * the legacy key untouched for the fallback/migration retry.
 */
export async function migrateLegacyLibrary(database: IDBDatabase): Promise<{
  migrated: boolean;
  dropped: number;
  legacyCorrupt: boolean;
}> {
  const existingSets = normalizeToolSets(
    await runLibraryTransaction(database, SETS_STORE, "readonly", (transaction) =>
      requestResult(transaction.objectStore(SETS_STORE).getAll()),
    ),
  );
  const legacy = readLegacyLocalToolSets();
  const fallbackMeta = readLegacyFallbackMeta();
  if (existingSets.length > 0) {
    if (!legacy.hasData) {
      clearLegacyFallbackMeta();
      return { migrated: false, dropped: 0, legacyCorrupt: false };
    }
    if (legacy.corrupt) return { migrated: false, dropped: 0, legacyCorrupt: true };
    const migratedMarker = await readMeta(database, LEGACY_MIGRATED_KEY);
    if (!fallbackMeta.present && migratedMarker === true) {
      // An old pre-migration key left behind after the one-time migration is
      // stale: never merge it over newer IndexedDB state or resurrect deletions.
      clearLegacyLocalToolSets();
      clearLegacyFallbackMeta();
      return { migrated: false, dropped: 0, legacyCorrupt: false };
    }
    if (!legacy.sets.length && !fallbackMeta.present) {
      clearLegacyLocalToolSets();
      clearLegacyFallbackMeta();
      return { migrated: false, dropped: legacy.dropped, legacyCorrupt: false };
    }
    const legacyIds = new Set(legacy.sets.map((set) => set.id));
    // Deletions recorded by the fallback controller apply only to sets still
    // absent from the snapshot; an unrelated IndexedDB set never disappears.
    const deleted = new Set(
      fallbackMeta.present ? fallbackMeta.deletedSetIds.filter((id) => !legacyIds.has(id)) : [],
    );
    const remaining = existingSets.filter((set) => !deleted.has(set.id));
    const merge = mergeLegacyToolSets(fallbackMeta.present ? remaining : existingSets, legacy.sets);
    const changed = merge.changed || remaining.length !== existingSets.length;
    if (changed) {
      await runLibraryTransaction(
        database,
        [SETS_STORE, META_STORE],
        "readwrite",
        (transaction) => {
          const sets = transaction.objectStore(SETS_STORE);
          sets.clear();
          for (const set of merge.sets as ToolSet[]) sets.put(set);
          transaction.objectStore(META_STORE).put({ key: LEGACY_MIGRATED_KEY, value: true });
        },
      );
    }
    // Only remove the legacy key after a successful merge/transaction.
    clearLegacyLocalToolSets();
    clearLegacyFallbackMeta();
    return {
      migrated: changed,
      dropped: legacy.dropped + merge.dropped,
      legacyCorrupt: false,
    };
  }
  if (!legacy.hasData) {
    clearLegacyFallbackMeta();
    return { migrated: false, dropped: 0, legacyCorrupt: false };
  }
  if (legacy.corrupt) {
    return { migrated: false, dropped: 0, legacyCorrupt: true };
  }
  if (!legacy.sets.length) {
    clearLegacyLocalToolSets();
    clearLegacyFallbackMeta();
    return { migrated: false, dropped: legacy.dropped, legacyCorrupt: false };
  }
  await runLibraryTransaction(database, [SETS_STORE, META_STORE], "readwrite", (transaction) => {
    const sets = transaction.objectStore(SETS_STORE);
    for (const set of legacy.sets) sets.put(set);
    transaction.objectStore(META_STORE).put({ key: LEGACY_MIGRATED_KEY, value: true });
  });
  // The transaction is committed at this point; removing the legacy key is safe.
  clearLegacyLocalToolSets();
  clearLegacyFallbackMeta();
  const migrated = await readMeta(database, LEGACY_MIGRATED_KEY);
  if (migrated !== true) {
    await runLibraryTransaction(database, META_STORE, "readwrite", (transaction) => {
      transaction.objectStore(META_STORE).put({ key: LEGACY_MIGRATED_KEY, value: true });
    });
  }
  return { migrated: true, dropped: legacy.dropped, legacyCorrupt: false };
}

/** Opens and runs the one-time legacy migration; closes the database handle. */
export async function openMigratedToolLibraryDatabase(): Promise<{
  database: IDBDatabase;
  migrated: boolean;
  dropped: number;
  legacyCorrupt: boolean;
}> {
  const database = await openToolLibraryDatabase();
  try {
    const migration = await migrateLegacyLibrary(database);
    return { database, ...migration };
  } catch (error) {
    database.close();
    throw error;
  }
}

export function closeToolLibraryDatabase(database: IDBDatabase | null): void {
  try {
    database?.close();
  } catch {
    // Closing an already closed handle is harmless.
  }
}

export function toolLibraryErrorCode(error: unknown): LibraryErrorCode {
  if (error instanceof ToolLibraryDbError) return error.code;
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (
      code === "limit" ||
      code === "storage" ||
      code === "quota" ||
      code === "unavailable" ||
      code === "pending" ||
      code === "setBudget" ||
      code === "storeBudget" ||
      code === "missingResource" ||
      code === "corrupt"
    ) {
      return code;
    }
  }
  return resolveStorageFailure(error);
}
