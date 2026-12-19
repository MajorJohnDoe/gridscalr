import {
  TOOL_GROUP_ID_MAX_LENGTH,
  TOOL_GROUP_NAME_MAX_LENGTH,
  TOOL_SET_MAX_GROUPS,
} from "../../../model/toolChest";
import type { ToolGroup, ToolSet } from "../../../model/types";
import { findToolSet } from "./apply";
import { orderedGroups } from "./groups";

/**
 * Pure subgroup mutations over a mutable sets array. The caller wraps exactly
 * one `withHomeSets` write per user action, so a project change is one undo
 * step and a local change is one immediate library write.
 */

function touch(set: ToolSet, now: string): void {
  set.revision += 1;
  set.updatedAt = now;
}

function compact(groups: ToolGroup[]): ToolGroup[] {
  return orderedGroups(groups).map((group, order) => ({ ...group, order }));
}

export function addGroupToSet(
  sets: ToolSet[],
  setId: string,
  input: { id: string; name: string },
  now: string,
): ToolGroup | null {
  const set = findToolSet(sets, setId);
  if (!set) return null;
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, TOOL_GROUP_NAME_MAX_LENGTH);
  const id = input.id.trim().slice(0, TOOL_GROUP_ID_MAX_LENGTH);
  if (!name || !id) return null;
  if ((set.groups ?? []).length >= TOOL_SET_MAX_GROUPS) return null;
  const next: ToolGroup = { id, name, order: orderedGroups(set.groups).length };
  set.groups = [...orderedGroups(set.groups), next];
  touch(set, now);
  return next;
}

export function renameGroupInSet(
  sets: ToolSet[],
  setId: string,
  groupId: string,
  name: string,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  const group = set?.groups?.find((entry) => entry.id === groupId);
  if (!set || !group) return false;
  const next = name.replace(/\s+/g, " ").trim().slice(0, TOOL_GROUP_NAME_MAX_LENGTH);
  if (!next) return false;
  group.name = next;
  touch(set, now);
  return true;
}

/**
 * Deletes a subgroup and leaves every tool in place: tools that pointed at it
 * become ungrouped and no tool is deleted indirectly. Remaining orders compact.
 */
export function deleteGroupFromSet(
  sets: ToolSet[],
  setId: string,
  groupId: string,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set || !(set.groups ?? []).some((group) => group.id === groupId)) return false;
  const remaining = compact((set.groups ?? []).filter((group) => group.id !== groupId));
  if (remaining.length) set.groups = remaining;
  else delete set.groups;
  for (const tool of set.tools) {
    if (tool.groupId === groupId) delete tool.groupId;
  }
  touch(set, now);
  return true;
}

/** Moves one subgroup by `step` positions; returns false when nothing changed. */
export function moveGroupByStep(
  sets: ToolSet[],
  setId: string,
  groupId: string,
  step: number,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set) return false;
  const ordered = orderedGroups(set.groups);
  const index = ordered.findIndex((group) => group.id === groupId);
  if (index < 0) return false;
  const target = Math.max(0, Math.min(ordered.length - 1, index + step));
  if (target === index) return false;
  const [moved] = ordered.splice(index, 1);
  ordered.splice(target, 0, moved);
  set.groups = ordered.map((group, order) => ({ ...group, order }));
  touch(set, now);
  return true;
}

/** Drops `groupId` immediately before `beforeGroupId` (or at the end). */
export function moveGroupBefore(
  sets: ToolSet[],
  setId: string,
  groupId: string,
  beforeGroupId: string | null,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set || groupId === beforeGroupId) return false;
  const ordered = orderedGroups(set.groups);
  const from = ordered.findIndex((group) => group.id === groupId);
  if (from < 0) return false;
  const [moved] = ordered.splice(from, 1);
  const to = beforeGroupId
    ? ordered.findIndex((group) => group.id === beforeGroupId)
    : ordered.length;
  if (beforeGroupId && to < 0) return false;
  ordered.splice(to < 0 ? ordered.length : to, 0, moved);
  const next = ordered.map((group, order) => ({ ...group, order }));
  if (JSON.stringify(next) === JSON.stringify(set.groups ?? [])) return false;
  set.groups = next;
  touch(set, now);
  return true;
}

/** Assigns one or more tools to a group (or `null` for ungrouped). */
export function assignToolsToGroup(
  sets: ToolSet[],
  setId: string,
  toolIds: readonly string[],
  groupId: string | null,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set) return false;
  if (groupId && !(set.groups ?? []).some((group) => group.id === groupId)) return false;
  const wanted = new Set(toolIds);
  let changed = false;
  for (const tool of set.tools) {
    if (!wanted.has(tool.id)) continue;
    if (groupId) {
      if (tool.groupId !== groupId) {
        tool.groupId = groupId;
        changed = true;
      }
    } else if (tool.groupId !== undefined) {
      delete tool.groupId;
      changed = true;
    }
  }
  if (changed) {
    for (const tool of set.tools) {
      if (wanted.has(tool.id)) tool.updatedAt = now;
    }
    touch(set, now);
  }
  return changed;
}

/** Reorders sets within one home by inserting `setId` before `beforeSetId`. */
export function moveSetBefore(
  sets: ToolSet[],
  setId: string,
  beforeSetId: string | null,
  now: string,
): boolean {
  if (setId === beforeSetId) return false;
  const ordered = sets
    .map((set, index) => ({ set, index }))
    .sort((left, right) => left.set.order - right.set.order || left.index - right.index)
    .map((entry) => entry.set);
  const previous = ordered.map((set) => set.id);
  const from = ordered.findIndex((set) => set.id === setId);
  if (from < 0) return false;
  const [moved] = ordered.splice(from, 1);
  const to = beforeSetId ? ordered.findIndex((set) => set.id === beforeSetId) : ordered.length;
  if (beforeSetId && to < 0) return false;
  const target = to < 0 ? ordered.length : to;
  ordered.splice(target, 0, moved);
  const next = ordered.map((set) => set.id);
  if (next.every((id, index) => id === previous[index])) return false;
  ordered.forEach((set, index) => {
    set.order = index;
  });
  touch(moved, now);
  return true;
}
