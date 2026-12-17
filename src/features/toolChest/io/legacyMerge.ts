import { LOCAL_LIBRARY_MAX_SETS } from "../../../model/assets";
import type { ToolSet } from "../../../model/types";
import { freeSetName } from "../model/set";

/**
 * Deterministic merge of legacy/fallback localStorage sets into an existing
 * IndexedDB library (ADR 0019). Fallback writes can contain edits or new sets
 * made while IndexedDB was failing; merging them after recovery must never
 * discard them and must not overwrite unrelated IndexedDB sets.
 */

export interface LegacyMergeResult {
  sets: ToolSet[];
  changed: boolean;
  dropped: number;
}

function preferLegacy(existing: ToolSet, legacy: ToolSet): boolean {
  if (legacy.revision !== existing.revision) return legacy.revision > existing.revision;
  if (legacy.updatedAt !== existing.updatedAt) return legacy.updatedAt > existing.updatedAt;
  return JSON.stringify(legacy) !== JSON.stringify(existing);
}

function uniqueName(set: ToolSet, others: readonly ToolSet[]): string {
  const taken = new Set(others.map((entry) => entry.name));
  return freeSetName(set.name, taken);
}

export function mergeLegacyToolSets(
  indexedSets: readonly ToolSet[],
  legacySets: readonly ToolSet[],
): LegacyMergeResult {
  const result = indexedSets.map((set) => structuredClone(set));
  const indexById = new Map(result.map((set, index) => [set.id, index]));
  let changed = false;
  let dropped = 0;
  for (const legacy of legacySets) {
    const clone = structuredClone(legacy);
    const existingIndex = indexById.get(clone.id);
    if (existingIndex !== undefined) {
      const existing = result[existingIndex];
      if (!preferLegacy(existing, clone)) continue;
      const others = result.filter((_, index) => index !== existingIndex);
      clone.name = uniqueName(clone, others);
      result[existingIndex] = clone;
      changed = true;
      continue;
    }
    if (result.length >= LOCAL_LIBRARY_MAX_SETS) {
      dropped += 1;
      continue;
    }
    clone.name = uniqueName(clone, result);
    indexById.set(clone.id, result.length);
    result.push(clone);
    changed = true;
  }
  return { sets: result, changed, dropped };
}
