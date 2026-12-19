import type { ToolChestTool, ToolGroup, ToolSet } from "../../../model/types";

/**
 * Pure schema-34 subgroup rules shared by the manager UI, copy plans and the
 * persistence paths. Groups live inside one set; a tool's `groupId` points at
 * a group in its own set and missing means ungrouped. Nothing here mutates
 * storage or DOM.
 */

export const UNGROUPED_GROUP_FILTER = "__ungrouped";

/** Groups in display order: lower `order` first, stored array order breaks ties. */
export function orderedGroups(groups: readonly ToolGroup[] | undefined): ToolGroup[] {
  if (!Array.isArray(groups)) return [];
  return groups
    .map((group, index) => ({ group, index }))
    .sort((left, right) => left.group.order - right.group.order || left.index - right.index)
    .map((entry) => entry.group);
}

export function findGroup(set: ToolSet, groupId: string | null | undefined): ToolGroup | null {
  if (!groupId) return null;
  return (set.groups ?? []).find((group) => group.id === groupId) ?? null;
}

export function toolsInGroup(set: ToolSet, groupId: string | null | undefined): ToolChestTool[] {
  if (!groupId) return set.tools.filter((tool) => !tool.groupId);
  return set.tools.filter((tool) => tool.groupId === groupId);
}

export function toolCountInGroup(set: ToolSet, groupId: string): number {
  return set.tools.filter((tool) => tool.groupId === groupId).length;
}

export function ungroupedToolCount(set: ToolSet): number {
  return set.tools.filter((tool) => !tool.groupId).length;
}

/** True when a tool's groupId resolves inside its own set; unknown ids are preserved. */
export function groupIdResolves(set: ToolSet, groupId: string | undefined): boolean {
  return Boolean(groupId && (set.groups ?? []).some((group) => group.id === groupId));
}

/**
 * Carries subgroup membership onto a tool rebuilt from the current selection.
 * Only a membership that resolves inside this set is preserved; an unresolved
 * or cross-set id is never re-created by a rebuild.
 */
export function preserveToolGroupMembership(
  rebuilt: ToolChestTool,
  existing: ToolChestTool,
  set: ToolSet,
): void {
  if (existing.groupId && groupIdResolves(set, existing.groupId)) {
    rebuilt.groupId = existing.groupId;
  } else {
    delete rebuilt.groupId;
  }
}

export interface CopiedGroups {
  groups: ToolGroup[];
  /** Source group id → new group id, first occurrence wins for duplicates. */
  idMap: Map<string, string>;
}

/**
 * Deep-copies groups with fresh stable ids. Orders compact to `0..n-1` while
 * preserving display order. Returns an empty list when the source has no
 * groups so callers never store an empty `groups` array.
 */
export function copyGroupsWithNewIds(
  source: readonly ToolGroup[] | undefined,
  createId: (prefix: "toolgroup") => string,
): CopiedGroups {
  const idMap = new Map<string, string>();
  const ordered = orderedGroups(source);
  const groups: ToolGroup[] = [];
  for (const [index, group] of ordered.entries()) {
    const id = createId("toolgroup");
    if (!idMap.has(group.id)) idMap.set(group.id, id);
    groups.push({ id, name: group.name, order: index });
  }
  return { groups, idMap };
}

/**
 * Remaps membership for copied tools: known group ids follow the map, while an
 * unknown id is preserved unchanged so a dangling reference is never silently
 * dropped or rewritten.
 */
export function remapToolGroupIds(
  tools: readonly ToolChestTool[],
  idMap: ReadonlyMap<string, string>,
): ToolChestTool[] {
  return tools.map((tool) => {
    const copy = structuredClone(tool);
    if (copy.groupId && idMap.has(copy.groupId)) copy.groupId = idMap.get(copy.groupId)!;
    return copy;
  });
}

/** A free group name inside one set; duplicates are only created explicitly. */
export function freeGroupName(name: string, groups: readonly ToolGroup[]): string {
  const taken = new Set(groups.map((group) => group.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  let suffix = 2;
  while (taken.has(`${name} (${suffix})`.toLowerCase())) suffix += 1;
  return `${name} (${suffix})`;
}

export function groupNameTaken(
  name: string,
  groups: readonly ToolGroup[],
  exceptId?: string,
): boolean {
  const wanted = name.trim().toLowerCase();
  return groups.some(
    (group) => group.id !== exceptId && group.name.trim().toLowerCase() === wanted,
  );
}
