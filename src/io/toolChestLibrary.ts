import { LOCAL_LIBRARY_MAX_SETS } from "../model/assets";
import type { ToolSet } from "../model/types";
import { normalizeToolSets } from "./projectFile/toolChest";

/**
 * Legacy localStorage storage for the computer Tool Chest library plus the
 * tiny facade shared with the takeoff-template feature, which cannot import
 * the Tool Chest feature's public surface without creating an import cycle.
 * The Tool Chest feature registers its live in-memory library host here at
 * module load; a direct `storage` argument always exercises legacy storage
 * (used by the migration/fallback tests and local-library unit tests).
 *
 * Schema 31 moves the computer library into a separate IndexedDB database
 * (ADR 0019); this legacy key is read once during migration and remains the
 * fallback when IndexedDB is unavailable or blocked.
 */

export const TOOL_CHEST_LIBRARY_KEY = "gridscalr.toolChest.v1";
export const TOOL_CHEST_LIBRARY_LIMIT = LOCAL_LIBRARY_MAX_SETS;
const DISPLAY_NAME_KEY = "gridscalr.toolChest.displayName.v1";

export interface ToolLibraryKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): ToolLibraryKeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function storageOr(storage?: ToolLibraryKeyValueStorage): ToolLibraryKeyValueStorage | null {
  return storage ?? defaultStorage();
}

export interface LocalLibraryLoadResult {
  sets: ToolSet[];
  /** Sets beyond the library limit that were not loaded. */
  dropped: number;
}

export type LocalLibrarySaveFailure =
  | "limit"
  | "storage"
  | "quota"
  | "unavailable"
  | "pending"
  | "setBudget"
  | "storeBudget"
  | "missingResource"
  | "corrupt";
export type LocalLibrarySaveResult = { ok: true } | { ok: false; reason: LocalLibrarySaveFailure };

export interface LegacyLocalStorageRead {
  sets: ToolSet[];
  dropped: number;
  hasData: boolean;
  corrupt: boolean;
}

/** Reads the legacy schema 30 localStorage library; corrupt data reads empty. */
export function readLegacyLocalToolSets(
  storage?: ToolLibraryKeyValueStorage,
): LegacyLocalStorageRead {
  const store = storageOr(storage);
  if (!store) return { sets: [], dropped: 0, hasData: false, corrupt: false };
  try {
    const raw = store.getItem(TOOL_CHEST_LIBRARY_KEY);
    if (!raw) return { sets: [], dropped: 0, hasData: false, corrupt: false };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { sets: [], dropped: 0, hasData: true, corrupt: true };
    const normalized = normalizeToolSets(parsed);
    return {
      sets: normalized.slice(0, TOOL_CHEST_LIBRARY_LIMIT),
      dropped: Math.max(0, normalized.length - TOOL_CHEST_LIBRARY_LIMIT),
      hasData: true,
      corrupt: false,
    };
  } catch {
    return { sets: [], dropped: 0, hasData: true, corrupt: true };
  }
}

/** Removes the legacy key only after a successful transactional migration. */
export function clearLegacyLocalToolSets(storage?: ToolLibraryKeyValueStorage): void {
  const store = storageOr(storage);
  if (!store) return;
  try {
    store.removeItem(TOOL_CHEST_LIBRARY_KEY);
  } catch {
    // Leaving the key is safe; migration will retry on the next open.
  }
}

/** Writes the legacy localStorage library; used by fallback and migration tests. */
export function writeLegacyLocalToolSets(
  sets: readonly ToolSet[],
  storage?: ToolLibraryKeyValueStorage,
): LocalLibrarySaveResult {
  if (sets.length > TOOL_CHEST_LIBRARY_LIMIT) return { ok: false, reason: "limit" };
  const store = storageOr(storage);
  if (!store) return { ok: false, reason: "storage" };
  try {
    store.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify(sets));
    return { ok: true };
  } catch (error) {
    const name =
      typeof error === "object" && error !== null ? (error as { name?: unknown }).name : "";
    return { ok: false, reason: name === "QuotaExceededError" ? "quota" : "storage" };
  }
}

export interface ToolLibraryHost {
  loadLocalToolSets: (storage?: ToolLibraryKeyValueStorage) => ToolSet[];
  loadLocalToolSetsWithReport: (storage?: ToolLibraryKeyValueStorage) => LocalLibraryLoadResult;
  saveLocalToolSets: (
    sets: readonly ToolSet[],
    storage?: ToolLibraryKeyValueStorage,
  ) => LocalLibrarySaveResult;
}

let host: ToolLibraryHost | null = null;

/** Called by the Tool Chest feature module at load; keeps the lower layer cycle-free. */
export function registerToolLibraryHost(next: ToolLibraryHost): void {
  host = next;
}

export function loadLocalToolSetsWithReport(
  storage?: ToolLibraryKeyValueStorage,
): LocalLibraryLoadResult {
  if (!storage && host) return host.loadLocalToolSetsWithReport();
  const legacy = readLegacyLocalToolSets(storage);
  return { sets: legacy.sets, dropped: legacy.dropped };
}

export function loadLocalToolSets(storage?: ToolLibraryKeyValueStorage): ToolSet[] {
  if (!storage && host) return host.loadLocalToolSets();
  return readLegacyLocalToolSets(storage).sets;
}

export function saveLocalToolSets(
  sets: readonly ToolSet[],
  storage?: ToolLibraryKeyValueStorage,
): LocalLibrarySaveResult {
  if (!storage && host) return host.saveLocalToolSets(sets);
  return writeLegacyLocalToolSets(sets, storage);
}

/** The optional local display name for `{user}` tokens; empty means unset. */
export function loadDisplayName(storage?: ToolLibraryKeyValueStorage): string {
  const store = storageOr(storage);
  if (!store) return "";
  try {
    return (store.getItem(DISPLAY_NAME_KEY) ?? "").trim().slice(0, 80);
  } catch {
    return "";
  }
}

export function saveDisplayName(name: string, storage?: ToolLibraryKeyValueStorage): void {
  const store = storageOr(storage);
  if (!store) return;
  try {
    const value = name.trim().slice(0, 80);
    if (value) store.setItem(DISPLAY_NAME_KEY, value);
    else store.removeItem(DISPLAY_NAME_KEY);
  } catch {
    // A display name is a convenience; placement can still ask inline.
  }
}
