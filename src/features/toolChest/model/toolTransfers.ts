import type { ToolChestTool, ToolSet } from "../../../model/types";
import { findToolSet } from "./apply";
import type { CopyConflictChoice } from "./copyPlan";
import { findToolByName, freeToolNameIn } from "./toolConflicts";

/**
 * Pure tool move/copy mutations. Same-home moves keep the tool id and are one
 * project undo step through the caller's single write; copies get a fresh id
 * and never mutate the source. Name conflicts follow `copyPlan`'s choices:
 * create a numbered copy (default), replace the existing tool in place, or
 * skip the conflicting tool so non-conflicting tools still transfer.
 */

/** Reorders tool ids inside `set.tools`: insert `beforeToolId` or at the end. */
export function moveToolsBefore(
  set: ToolSet,
  toolIds: readonly string[],
  beforeToolId: string | null,
): boolean {
  if (beforeToolId && toolIds.includes(beforeToolId)) return false;
  const wanted = new Set(toolIds);
  const moving = set.tools.filter((tool) => wanted.has(tool.id));
  if (!moving.length) return false;
  const rest = set.tools.filter((tool) => !wanted.has(tool.id));
  let index = beforeToolId ? rest.findIndex((tool) => tool.id === beforeToolId) : rest.length;
  if (beforeToolId && index < 0) index = rest.length;
  rest.splice(index, 0, ...moving);
  if (rest.every((tool, position) => tool === set.tools[position])) return false;
  set.tools = rest;
  return true;
}

function cloneToolForTarget(
  tool: ToolChestTool,
  newId: string,
  name: string,
  now: string,
): ToolChestTool {
  const copy = structuredClone(tool);
  copy.id = newId;
  copy.name = name;
  copy.createdAt = now;
  copy.updatedAt = now;
  return copy;
}

export interface TransferToolsResult {
  moved: number;
  copied: number;
  /** Template-reference tools skipped by a cross-home copy. */
  skipped?: number;
  /** Target-name conflicts skipped by the explicit "skip" conflict choice. */
  conflictsSkipped?: number;
}

function touch(set: ToolSet, now: string): void {
  set.revision += 1;
  set.updatedAt = now;
}

function applyTargetGroup(tool: ToolChestTool, targetGroup: string | null): void {
  if (targetGroup) tool.groupId = targetGroup;
  else delete tool.groupId;
}

/**
 * Moves tools inside one home between sets and/or subgroups. One call yields
 * one project undo step. The source tool keeps its id; a target group id is
 * applied only when it exists in the destination set. Optional `beforeToolId`
 * inserts at that position. Same set + same group + no reorder is a no-op.
 * Crossing sets resolves target name conflicts with `conflictChoice`:
 * "copy" suffixes the moved tool, "replace" overwrites the matching tool in
 * place, and "skip" leaves the conflicting tool in the source set.
 */
export function moveToolsWithinHome(
  sets: ToolSet[],
  options: {
    fromSetId: string;
    toSetId: string;
    toolIds: readonly string[];
    groupId?: string | null;
    beforeToolId?: string | null;
    now: string;
    conflictChoice?: CopyConflictChoice;
  },
): TransferToolsResult {
  const from = findToolSet(sets, options.fromSetId);
  const to = findToolSet(sets, options.toSetId);
  if (!from || !to) return { moved: 0, copied: 0 };
  const wanted = new Set(options.toolIds);
  const moving = from.tools.filter((tool) => wanted.has(tool.id));
  if (!moving.length) return { moved: 0, copied: 0 };
  const hasGroup = Boolean(options.groupId);
  const targetGroup = hasGroup
    ? (to.groups ?? []).some((group) => group.id === options.groupId)
      ? options.groupId!
      : null
    : null;
  if (from.id === to.id) {
    let changed = false;
    for (const tool of moving) {
      if (targetGroup) {
        if (tool.groupId !== targetGroup) {
          tool.groupId = targetGroup;
          changed = true;
        }
      } else if (options.groupId === null && tool.groupId !== undefined) {
        delete tool.groupId;
        changed = true;
      }
    }
    if (options.beforeToolId !== undefined) {
      const ids = moving.map((tool) => tool.id);
      if (moveToolsBefore(to, ids, options.beforeToolId)) changed = true;
    }
    if (changed) {
      for (const tool of moving) tool.updatedAt = options.now;
      touch(to, options.now);
    }
    return { moved: changed ? moving.length : 0, copied: 0 };
  }
  const choice = options.conflictChoice ?? "copy";
  const existingTools = [...to.tools];
  const candidates: ToolChestTool[] = [];
  let conflictsSkipped = 0;
  for (const tool of moving) {
    if (choice === "skip" && findToolByName(existingTools, tool.name)) {
      conflictsSkipped += 1;
      continue;
    }
    candidates.push(tool);
  }
  if (!candidates.length) {
    return conflictsSkipped ? { moved: 0, copied: 0, conflictsSkipped } : { moved: 0, copied: 0 };
  }
  const movedIds = new Set(candidates.map((tool) => tool.id));
  from.tools = from.tools.filter((tool) => !movedIds.has(tool.id));
  const workingNames = [...to.tools];
  const replaced = new Set<ToolChestTool>();
  const movedTools: ToolChestTool[] = [];
  for (const tool of candidates) {
    applyTargetGroup(tool, targetGroup);
    tool.updatedAt = options.now;
    const existing = findToolByName(existingTools, tool.name);
    if (existing && choice === "replace" && !replaced.has(existing)) {
      replaced.add(existing);
      const index = to.tools.indexOf(existing);
      if (index >= 0) {
        to.tools[index] = tool;
        workingNames.push(tool);
        continue;
      }
    }
    if (choice === "copy") tool.name = freeToolNameIn(workingNames, tool.name);
    workingNames.push(tool);
    movedTools.push(tool);
  }
  if (movedTools.length) {
    let insertIndex = options.beforeToolId
      ? to.tools.findIndex((tool) => tool.id === options.beforeToolId)
      : -1;
    if (insertIndex < 0) insertIndex = to.tools.length;
    to.tools.splice(insertIndex, 0, ...movedTools);
  }
  touch(from, options.now);
  touch(to, options.now);
  return {
    moved: candidates.length,
    copied: 0,
    ...(conflictsSkipped ? { conflictsSkipped } : {}),
  };
}

/**
 * Copies tools into another set (across homes, or an explicit copy inside one
 * home). Each copy gets a fresh id; the source is never mutated. Conflicts
 * follow `conflictChoice`: "copy" renames with a numeric suffix (default),
 * "replace" overwrites the matching target tool in place under its id and
 * name, and "skip" omits the conflicting copy.
 */
export function copyToolListIntoTargetSet(
  to: ToolSet,
  sources: readonly ToolChestTool[],
  options: {
    groupId?: string | null;
    beforeToolId?: string | null;
    createId: (prefix: "tool") => string;
    now: string;
    conflictChoice?: CopyConflictChoice;
  },
): TransferToolsResult {
  if (!sources.length) return { moved: 0, copied: 0 };
  const choice = options.conflictChoice ?? "copy";
  const targetGroup =
    options.groupId && (to.groups ?? []).some((group) => group.id === options.groupId)
      ? options.groupId
      : null;
  const existingTools = [...to.tools];
  const workingNames = [...to.tools];
  const copies: ToolChestTool[] = [];
  const replacements: Array<{ existing: ToolChestTool; copy: ToolChestTool }> = [];
  const replaced = new Set<ToolChestTool>();
  let conflictsSkipped = 0;
  for (const source of sources) {
    const existing = findToolByName(existingTools, source.name);
    if (existing && choice === "skip") {
      conflictsSkipped += 1;
      continue;
    }
    if (existing && choice === "replace" && !replaced.has(existing)) {
      replaced.add(existing);
      const copy = cloneToolForTarget(source, existing.id, existing.name, options.now);
      applyTargetGroup(copy, targetGroup);
      replacements.push({ existing, copy });
      workingNames.push(copy);
      continue;
    }
    const name = freeToolNameIn(workingNames, source.name);
    const copy = cloneToolForTarget(source, options.createId("tool"), name, options.now);
    applyTargetGroup(copy, targetGroup);
    copies.push(copy);
    workingNames.push(copy);
  }
  for (const { existing, copy } of replacements) {
    const index = to.tools.indexOf(existing);
    if (index >= 0) to.tools[index] = copy;
    else copies.push(copy);
  }
  if (copies.length) {
    const insertIndex = options.beforeToolId
      ? to.tools.findIndex((tool) => tool.id === options.beforeToolId)
      : -1;
    if (insertIndex >= 0) to.tools.splice(insertIndex, 0, ...copies);
    else to.tools.push(...copies);
  }
  const copied = copies.length + replacements.length;
  if (copied) touch(to, options.now);
  return {
    moved: 0,
    copied,
    ...(conflictsSkipped ? { conflictsSkipped } : {}),
  };
}

export function copyToolsIntoSet(
  sets: ToolSet[],
  options: {
    fromSetId: string;
    toSetId: string;
    toolIds: readonly string[];
    groupId?: string | null;
    beforeToolId?: string | null;
    createId: (prefix: "tool") => string;
    now: string;
    conflictChoice?: CopyConflictChoice;
  },
): TransferToolsResult {
  const from = findToolSet(sets, options.fromSetId);
  const to = findToolSet(sets, options.toSetId);
  if (!from || !to) return { moved: 0, copied: 0 };
  const wanted = new Set(options.toolIds);
  const sources = from.tools.filter((tool) => wanted.has(tool.id));
  return copyToolListIntoTargetSet(to, sources, {
    groupId: options.groupId,
    beforeToolId: options.beforeToolId,
    createId: options.createId,
    now: options.now,
    conflictChoice: options.conflictChoice,
  });
}

/** Deletes several tools from one set in a single mutation. */
export function removeToolsFromSet(
  sets: ToolSet[],
  setId: string,
  toolIds: readonly string[],
  now: string,
): number {
  const set = findToolSet(sets, setId);
  if (!set) return 0;
  const wanted = new Set(toolIds);
  const before = set.tools.length;
  set.tools = set.tools.filter((tool) => !wanted.has(tool.id));
  const removed = before - set.tools.length;
  if (removed) touch(set, now);
  return removed;
}

/** Sets the favourite flag on several tools in one mutation. */
export function setToolsFavorite(
  sets: ToolSet[],
  setId: string,
  toolIds: readonly string[],
  favorite: boolean,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set) return false;
  const wanted = new Set(toolIds);
  let changed = false;
  for (const tool of set.tools) {
    if (!wanted.has(tool.id) || tool.favorite === favorite) continue;
    tool.favorite = favorite;
    tool.updatedAt = now;
    changed = true;
  }
  if (changed) touch(set, now);
  return changed;
}

export type AddToolTagResult = "ok" | "exists" | "limit" | "invalid";

/** Adds one trimmed tag to a tool; tags are case-insensitively unique. */
export function addToolTagToSet(
  sets: ToolSet[],
  setId: string,
  toolId: string,
  rawTag: string,
  now: string,
): AddToolTagResult {
  const set = findToolSet(sets, setId);
  const tool = set?.tools.find((entry) => entry.id === toolId);
  if (!set || !tool) return "invalid";
  const tag = rawTag.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 32);
  if (!tag) return "invalid";
  if (tool.tags.some((entry) => entry.toLowerCase() === tag.toLowerCase())) return "exists";
  if (tool.tags.length >= 12) return "limit";
  tool.tags = [...tool.tags, tag];
  tool.updatedAt = now;
  touch(set, now);
  return "ok";
}
