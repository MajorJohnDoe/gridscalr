import { makeId } from "../../model/ids";
import type { ToolSet } from "../../model/types";
import { store } from "../../state/store";
import { findToolSet, updateToolInSet } from "./model/apply";
import type { CopyConflictChoice } from "./model/copyPlan";
import { collectToolAssetHashes, resourcesForHashes } from "./model/resources";
import { resourcesForSetInHome } from "./model/homeResources";
import type { ToolChestSource } from "./model/sourceFilter";
import {
  addToolTagToSet,
  copyToolListIntoTargetSet,
  moveToolsWithinHome,
  removeToolsFromSet,
  setToolsFavorite,
  type AddToolTagResult,
  type TransferToolsResult,
} from "./model/toolTransfers";
import { getLocalLibraryResources } from "./io/localLibrary";
import { nowIso, reportToolChestWriteFailure, setsForHome, withHomeSets } from "./state";

/**
 * Manager-level tool operations. Same-home moves keep tool ids and are one
 * project undo step; cross-home "move" is always an independent copy that
 * never touches the source home. Local writes happen immediately outside
 * project history. Every bulk action is one write.
 */

export interface ToolTransferRequest {
  fromHome: ToolChestSource;
  fromSetId: string;
  toolIds: string[];
  toHome: ToolChestSource;
  toSetId: string;
  /** Target subgroup id (null clears it); omitted keeps it only for a same-set move. */
  groupId?: string | null;
  beforeToolId?: string | null;
  /** How target-set name conflicts are resolved; omitted keeps `copyPlan`'s "copy". */
  conflictChoice?: CopyConflictChoice;
}

function canWrite(home: ToolChestSource): boolean {
  return home === "local" || (Boolean(store.project) && !store.readOnly);
}

function resourcesForToolIds(home: ToolChestSource, set: ToolSet, toolIds: readonly string[]) {
  const wanted = new Set(toolIds);
  const hashes = new Set<string>();
  for (const tool of set.tools) {
    if (!wanted.has(tool.id)) continue;
    for (const hash of collectToolAssetHashes(tool)) hashes.add(hash);
  }
  if (!hashes.size) return [];
  const all = resourcesForSetInHome(home, set, store.project, getLocalLibraryResources());
  return resourcesForHashes([...hashes], all);
}

function sourceTools(set: ToolSet, toolIds: readonly string[]) {
  const wanted = new Set(toolIds);
  return set.tools.filter((tool) => wanted.has(tool.id));
}

/** Moves within one home, or copies across homes, in one write. */
export function transferToolsForHome(request: ToolTransferRequest): TransferToolsResult {
  const empty: TransferToolsResult = { moved: 0, copied: 0 };
  if (!request.toolIds.length) return empty;
  if (!canWrite(request.toHome)) return empty;
  const fromSet = findToolSet(setsForHome(request.fromHome), request.fromSetId);
  if (!fromSet) return empty;
  if (!findToolSet(setsForHome(request.toHome), request.toSetId)) return empty;
  const now = nowIso();

  if (request.fromHome !== request.toHome) {
    const requested = sourceTools(fromSet, request.toolIds);
    const sources = requested.filter((tool) => tool.type !== "templateRef");
    const skipped = requested.length - sources.length;
    if (!sources.length) return skipped ? { ...empty, skipped } : empty;
    const resources = resourcesForToolIds(request.fromHome, fromSet, request.toolIds);
    const result = withHomeSets(
      request.toHome,
      (sets) => {
        const to = findToolSet(sets, request.toSetId);
        if (!to) return empty;
        const outcome = copyToolListIntoTargetSet(to, sources, {
          groupId: request.groupId,
          beforeToolId: request.beforeToolId,
          createId: (prefix) => makeId(prefix),
          now,
          conflictChoice: request.conflictChoice,
        });
        return skipped ? { ...outcome, skipped } : outcome;
      },
      resources,
    );
    if (!result.ok) {
      reportToolChestWriteFailure(result.reason);
      return empty;
    }
    return result.value;
  }

  const result = withHomeSets(request.toHome, (sets) =>
    moveToolsWithinHome(sets, {
      fromSetId: request.fromSetId,
      toSetId: request.toSetId,
      toolIds: request.toolIds,
      groupId: request.groupId,
      beforeToolId: request.beforeToolId,
      now,
      conflictChoice: request.conflictChoice,
    }),
  );
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return empty;
  }
  return result.value;
}

/** Explicit copy: always fresh ids and conflict suffixes; source never mutates. */
export function copyToolsForHome(request: ToolTransferRequest): TransferToolsResult {
  const empty: TransferToolsResult = { moved: 0, copied: 0 };
  if (!request.toolIds.length) return empty;
  if (!canWrite(request.toHome)) return empty;
  const fromSet = findToolSet(setsForHome(request.fromHome), request.fromSetId);
  if (!fromSet) return empty;
  if (!findToolSet(setsForHome(request.toHome), request.toSetId)) return empty;
  const requested = sourceTools(fromSet, request.toolIds);
  const crossHome = request.fromHome !== request.toHome;
  const sources = crossHome ? requested.filter((tool) => tool.type !== "templateRef") : requested;
  const skipped = requested.length - sources.length;
  if (!sources.length) return skipped ? { ...empty, skipped } : empty;
  const resources = resourcesForToolIds(
    request.fromHome,
    fromSet,
    sources.map((tool) => tool.id),
  );
  const result = withHomeSets(
    request.toHome,
    (sets) => {
      const to = findToolSet(sets, request.toSetId);
      if (!to) return empty;
      const outcome = copyToolListIntoTargetSet(to, sources, {
        groupId: request.groupId,
        beforeToolId: request.beforeToolId,
        createId: (prefix) => makeId(prefix),
        now: nowIso(),
        conflictChoice: request.conflictChoice,
      });
      return skipped ? { ...outcome, skipped } : outcome;
    },
    resources,
  );
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return empty;
  }
  return result.value;
}

export function renameToolForHome(
  home: ToolChestSource,
  setId: string,
  toolId: string,
  rawName: string,
): boolean {
  if (!canWrite(home)) return false;
  const name = rawName.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!name) return false;
  const result = withHomeSets(home, (sets) => {
    const set = findToolSet(sets, setId);
    const tool = set?.tools.find((entry) => entry.id === toolId);
    if (!set || !tool) return false;
    return updateToolInSet(sets, setId, { ...structuredClone(tool), name }, nowIso());
  });
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function addToolTagForHome(
  home: ToolChestSource,
  setId: string,
  toolId: string,
  tag: string,
): AddToolTagResult {
  if (!canWrite(home)) return "invalid";
  const result = withHomeSets(home, (sets) => addToolTagToSet(sets, setId, toolId, tag, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return "invalid";
  }
  return result.value;
}

export function setToolsFavouriteForHome(
  home: ToolChestSource,
  setId: string,
  toolIds: readonly string[],
  favorite: boolean,
): boolean {
  if (!canWrite(home) || !toolIds.length) return false;
  const result = withHomeSets(home, (sets) =>
    setToolsFavorite(sets, setId, toolIds, favorite, nowIso()),
  );
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function deleteToolsForHome(
  home: ToolChestSource,
  setId: string,
  toolIds: readonly string[],
): number {
  if (!canWrite(home) || !toolIds.length) return 0;
  const result = withHomeSets(home, (sets) => removeToolsFromSet(sets, setId, toolIds, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return 0;
  }
  return result.value;
}

/**
 * Reorders selected tools before another tool (or to the end) in one set.
 * An optional target subgroup moves the tools into that subgroup in the same
 * single write, matching a drop onto another card; omitting it keeps current
 * membership and null clears it.
 */
export function reorderToolsForHome(
  home: ToolChestSource,
  setId: string,
  toolIds: readonly string[],
  beforeToolId: string | null,
  groupId?: string | null,
): boolean {
  if (!canWrite(home) || !toolIds.length) return false;
  const result = withHomeSets(home, (sets) => {
    const outcome = moveToolsWithinHome(sets, {
      fromSetId: setId,
      toSetId: setId,
      toolIds,
      groupId,
      beforeToolId,
      now: nowIso(),
    });
    return outcome.moved > 0;
  });
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}
