import { normalizeToolSets } from "../../../io/projectFile/toolChest";
import type { ToolSet } from "../../../model/types";

/**
 * App-local tool library (the stamp-defaults / takeoff-template-library
 * precedent): this computer's own sets, in localStorage, outside every
 * project file. Phase 1 stores text/vector metadata only — no images.
 * Storage failures (quota, blocked storage, corrupt JSON) degrade to an
 * empty library; a project must still open and work without it.
 */

export const TOOL_CHEST_LIBRARY_KEY = "gridscalr.toolChest.v1";
export const TOOL_CHEST_LIBRARY_LIMIT = 100;
const DISPLAY_NAME_KEY = "gridscalr.toolChest.displayName.v1";

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function storageOr(storage?: KeyValueStorage): KeyValueStorage | null {
  return storage ?? defaultStorage();
}

export interface LocalLibraryLoadResult {
  sets: ToolSet[];
  /** Sets beyond the library limit that were not loaded. */
  dropped: number;
}

export type LocalLibrarySaveFailure = "limit" | "storage";
export type LocalLibrarySaveResult = { ok: true } | { ok: false; reason: LocalLibrarySaveFailure };

/**
 * Loads local sets through the schema 30 normalizer and reports any entries
 * beyond the fixed library limit; corrupt data reads empty.
 */
export function loadLocalToolSetsWithReport(storage?: KeyValueStorage): LocalLibraryLoadResult {
  const store = storageOr(storage);
  if (!store) return { sets: [], dropped: 0 };
  try {
    const raw = store.getItem(TOOL_CHEST_LIBRARY_KEY);
    if (!raw) return { sets: [], dropped: 0 };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { sets: [], dropped: 0 };
    const normalized = normalizeToolSets(parsed);
    return {
      sets: normalized.slice(0, TOOL_CHEST_LIBRARY_LIMIT),
      dropped: Math.max(0, normalized.length - TOOL_CHEST_LIBRARY_LIMIT),
    };
  } catch {
    return { sets: [], dropped: 0 };
  }
}

/** Loads local sets through the schema 30 normalizer; corrupt data reads empty. */
export function loadLocalToolSets(storage?: KeyValueStorage): ToolSet[] {
  return loadLocalToolSetsWithReport(storage).sets;
}

/**
 * Persists local sets. An over-limit library is rejected rather than silently
 * sliced, and storage/quota failures are returned for the caller to report.
 */
export function saveLocalToolSets(
  sets: readonly ToolSet[],
  storage?: KeyValueStorage,
): LocalLibrarySaveResult {
  if (sets.length > TOOL_CHEST_LIBRARY_LIMIT) return { ok: false, reason: "limit" };
  const store = storageOr(storage);
  if (!store) return { ok: false, reason: "storage" };
  try {
    store.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify(sets));
    return { ok: true };
  } catch {
    return { ok: false, reason: "storage" };
  }
}

/** The optional local display name for `{user}` tokens; empty means unset. */
export function loadDisplayName(storage?: KeyValueStorage): string {
  const store = storageOr(storage);
  if (!store) return "";
  try {
    return (store.getItem(DISPLAY_NAME_KEY) ?? "").trim().slice(0, 80);
  } catch {
    return "";
  }
}

export function saveDisplayName(name: string, storage?: KeyValueStorage): void {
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
