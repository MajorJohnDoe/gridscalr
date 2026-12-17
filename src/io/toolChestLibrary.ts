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
 * (ADR 0019). The old pre-migration key is a raw JSON array of sets and is read
 * once during migration. A fallback snapshot written by the controller is a
 * versioned envelope in the same key: one `setItem` commits the complete sets
 * array, the cumulative deletion tombstones and the fallback marker together,
 * so a quota failure cannot leave unmarked fallback data or lose tombstones.
 */

export const TOOL_CHEST_LIBRARY_KEY = "gridscalr.toolChest.v1";
export const TOOL_CHEST_LIBRARY_LIMIT = LOCAL_LIBRARY_MAX_SETS;
const FALLBACK_ENVELOPE_VERSION = 2;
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

function storageFailureReason(error: unknown): "quota" | "storage" {
  const name =
    typeof error === "object" && error !== null ? (error as { name?: unknown }).name : "";
  return name === "QuotaExceededError" ? "quota" : "storage";
}

function normalizeDeletedSetIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .filter((id): id is string => typeof id === "string" && id.trim() !== "")
        .map((id) => id.trim()),
    ),
  ].sort();
}

function isFallbackEnvelope(parsed: unknown): parsed is {
  version: number;
  sets?: unknown;
  deletedSetIds?: unknown;
} {
  return (
    typeof parsed === "object" &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    (parsed as { version?: unknown }).version === FALLBACK_ENVELOPE_VERSION
  );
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
  /** True when the key holds a marked fallback envelope written by the controller. */
  fallback: boolean;
  /** Set ids the fallback snapshot deleted since the library last loaded. */
  deletedSetIds: string[];
}

/**
 * Reads the legacy schema 30 localStorage library (raw array) or a marked
 * fallback envelope; corrupt data reads empty and is reported.
 */
export function readLegacyLocalToolSets(
  storage?: ToolLibraryKeyValueStorage,
): LegacyLocalStorageRead {
  const store = storageOr(storage);
  if (!store) {
    return {
      sets: [],
      dropped: 0,
      hasData: false,
      corrupt: false,
      fallback: false,
      deletedSetIds: [],
    };
  }
  try {
    const raw = store.getItem(TOOL_CHEST_LIBRARY_KEY);
    if (!raw) {
      return {
        sets: [],
        dropped: 0,
        hasData: false,
        corrupt: false,
        fallback: false,
        deletedSetIds: [],
      };
    }
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = normalizeToolSets(parsed);
      return {
        sets: normalized.slice(0, TOOL_CHEST_LIBRARY_LIMIT),
        dropped: Math.max(0, normalized.length - TOOL_CHEST_LIBRARY_LIMIT),
        hasData: true,
        corrupt: false,
        fallback: false,
        deletedSetIds: [],
      };
    }
    if (isFallbackEnvelope(parsed)) {
      const deletedSetIds = normalizeDeletedSetIds(parsed.deletedSetIds);
      if (
        !Array.isArray(parsed.sets) ||
        (parsed.deletedSetIds !== undefined && !Array.isArray(parsed.deletedSetIds))
      ) {
        return {
          sets: [],
          dropped: 0,
          hasData: true,
          corrupt: true,
          fallback: true,
          deletedSetIds,
        };
      }
      const normalized = normalizeToolSets(parsed.sets);
      return {
        sets: normalized.slice(0, TOOL_CHEST_LIBRARY_LIMIT),
        dropped: Math.max(0, normalized.length - TOOL_CHEST_LIBRARY_LIMIT),
        hasData: true,
        corrupt: false,
        fallback: true,
        deletedSetIds,
      };
    }
    return {
      sets: [],
      dropped: 0,
      hasData: true,
      corrupt: true,
      fallback: false,
      deletedSetIds: [],
    };
  } catch {
    return {
      sets: [],
      dropped: 0,
      hasData: true,
      corrupt: true,
      fallback: false,
      deletedSetIds: [],
    };
  }
}

/** Removes the legacy/fallback key only after a successful transactional migration. */
export function clearLegacyLocalToolSets(storage?: ToolLibraryKeyValueStorage): void {
  const store = storageOr(storage);
  if (!store) return;
  try {
    store.removeItem(TOOL_CHEST_LIBRARY_KEY);
  } catch {
    // Leaving the key is safe; migration will retry on the next open.
  }
}

/**
 * Writes a complete fallback library snapshot as a single marked envelope in
 * one `setItem` commit: sets, cumulative set deletions and the fallback marker
 * cannot diverge, and a quota failure leaves the previous snapshot and
 * tombstones intact and returns a failure instead of claiming success.
 */
export function writeLegacyFallbackSnapshot(
  sets: readonly ToolSet[],
  newlyDeletedIds: readonly string[],
  storage?: ToolLibraryKeyValueStorage,
): LocalLibrarySaveResult {
  if (sets.length > TOOL_CHEST_LIBRARY_LIMIT) return { ok: false, reason: "limit" };
  const store = storageOr(storage);
  if (!store) return { ok: false, reason: "storage" };
  const existing = readLegacyLocalToolSets(storage);
  const present = new Set(sets.map((set) => set.id));
  const deleted = new Set(existing.fallback ? existing.deletedSetIds : []);
  for (const id of newlyDeletedIds) deleted.add(id);
  for (const id of present) deleted.delete(id);
  const envelope = {
    version: FALLBACK_ENVELOPE_VERSION,
    sets,
    deletedSetIds: normalizeDeletedSetIds([...deleted]),
  };
  try {
    store.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: storageFailureReason(error) };
  }
}

/**
 * Clears a marked fallback snapshot after a successful IndexedDB commit. An
 * unmarked raw legacy key is left for the one-time migration or stale-key
 * guard, because it may be an old pre-migration library.
 */
export function clearLegacyFallbackSnapshot(storage?: ToolLibraryKeyValueStorage): void {
  const store = storageOr(storage);
  if (!store) return;
  if (!readLegacyLocalToolSets(storage).fallback) return;
  try {
    store.removeItem(TOOL_CHEST_LIBRARY_KEY);
  } catch {
    // Leaving a marked fallback snapshot is safe; recovery merges it again.
  }
}

/** Writes the unmarked legacy localStorage array; used by legacy tests and setup. */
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
    return { ok: false, reason: storageFailureReason(error) };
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
