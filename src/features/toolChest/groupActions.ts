import { makeId } from "../../model/ids";
import type { ToolGroup } from "../../model/types";
import { store } from "../../state/store";
import {
  addGroupToSet,
  assignToolsToGroup,
  deleteGroupFromSet,
  moveGroupBefore,
  moveGroupByStep,
  moveSetBefore,
  renameGroupInSet,
} from "./model/groupMutations";
import type { ToolChestSource } from "./model/sourceFilter";
import { nowIso, reportToolChestWriteFailure, withHomeSets } from "./state";

/**
 * Subgroup and set-reorder controller. Every call is one `withHomeSets` write:
 * one store mutation (one undo step) in the project, immediate and outside
 * project history in the computer library. Deleting a group never deletes a
 * tool; its tools become ungrouped.
 */

function canWrite(home: ToolChestSource): boolean {
  return home === "local" || (Boolean(store.project) && !store.readOnly);
}

function write(
  home: ToolChestSource,
  apply: (sets: Parameters<typeof addGroupToSet>[0]) => boolean,
) {
  if (!canWrite(home)) return { ok: false as const, reason: "project" as const, value: false };
  return withHomeSets(home, (sets) => apply(sets));
}

export function createGroupForHome(
  home: ToolChestSource,
  setId: string,
  name: string,
): ToolGroup | null {
  if (!canWrite(home)) return null;
  let created: ToolGroup | null = null;
  const result = withHomeSets(home, (sets) => {
    created = addGroupToSet(sets, setId, { id: makeId("toolgroup"), name }, nowIso());
    return created;
  });
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return null;
  }
  return result.value;
}

export function renameGroupForHome(
  home: ToolChestSource,
  setId: string,
  groupId: string,
  name: string,
): boolean {
  const result = write(home, (sets) => renameGroupInSet(sets, setId, groupId, name, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function deleteGroupForHome(home: ToolChestSource, setId: string, groupId: string): boolean {
  const result = write(home, (sets) => deleteGroupFromSet(sets, setId, groupId, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function reorderGroupForHome(
  home: ToolChestSource,
  setId: string,
  groupId: string,
  step: number,
): boolean {
  const result = write(home, (sets) => moveGroupByStep(sets, setId, groupId, step, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function moveGroupBeforeForHome(
  home: ToolChestSource,
  setId: string,
  groupId: string,
  beforeGroupId: string | null,
): boolean {
  const result = write(home, (sets) =>
    moveGroupBefore(sets, setId, groupId, beforeGroupId, nowIso()),
  );
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function assignToolsToGroupForHome(
  home: ToolChestSource,
  setId: string,
  toolIds: readonly string[],
  groupId: string | null,
): boolean {
  if (!toolIds.length) return false;
  const result = write(home, (sets) => assignToolsToGroup(sets, setId, toolIds, groupId, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

/** Reorders one set before another set (or to the end) inside its own home. */
export function moveSetBeforeForHome(
  home: ToolChestSource,
  setId: string,
  beforeSetId: string | null,
): boolean {
  const result = write(home, (sets) => moveSetBefore(sets, setId, beforeSetId, nowIso()));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

/** Creates a subgroup and moves tools into it in one write (one undo step). */
export function assignToolsToNewGroupForHome(
  home: ToolChestSource,
  setId: string,
  name: string,
  toolIds: readonly string[],
): ToolGroup | null {
  if (!canWrite(home) || !toolIds.length) return null;
  let created: ToolGroup | null = null;
  const result = withHomeSets(home, (sets) => {
    const now = nowIso();
    created = addGroupToSet(sets, setId, { id: makeId("toolgroup"), name }, now);
    if (!created) return false;
    return assignToolsToGroup(sets, setId, toolIds, created.id, now);
  });
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return null;
  }
  return result.value ? created : null;
}
