import type { ToolChestSource } from "./sourceFilter";

/**
 * Pure drag/drop target resolution for the Tool Chest manager. The DOM layer
 * only reads data attributes and pointer positions; what a drop means — move
 * inside one home, independent copy across homes, set/group reorder, where a
 * file lands — is decided here so tests can prove the rules without a browser.
 */

export interface ToolDragSource {
  kind: "tools";
  fromHome: ToolChestSource;
  fromSetId: string;
  toolIds: string[];
}

export interface SetDragSource {
  kind: "set";
  home: ToolChestSource;
  setId: string;
}

export interface GroupDragSource {
  kind: "group";
  home: ToolChestSource;
  setId: string;
  groupId: string;
}

export type ManagerDragSource = ToolDragSource | SetDragSource | GroupDragSource;

export interface DropTarget {
  kind: "set" | "group" | "tool" | "surface" | "empty-group";
  home: ToolChestSource;
  setId: string;
  /** Target subgroup id; null means ungrouped. */
  groupId: string | null;
  /** Insert before this tool; null appends at the end of the target subgroup. */
  beforeToolId?: string | null;
}

export type DropAction = "move" | "copy";

export interface ToolDropPlan {
  action: DropAction;
  toHome: ToolChestSource;
  toSetId: string;
  /** Null clears membership; undefined keeps it for an in-place same-set move. */
  groupId: string | null;
  beforeToolId: string | null;
}

/** Same home moves; a different home is always an independent copy. */
export function dropActionFor(fromHome: ToolChestSource, toHome: ToolChestSource): DropAction {
  return fromHome === toHome ? "move" : "copy";
}

/** Resolves the plan for dropping dragged tools on a manager target. */
export function planToolDrop(source: ToolDragSource, target: DropTarget): ToolDropPlan {
  const action = dropActionFor(source.fromHome, target.home);
  return {
    action,
    toHome: target.home,
    toSetId: target.setId,
    groupId: target.groupId,
    beforeToolId: target.kind === "tool" ? (target.beforeToolId ?? null) : null,
  };
}

export function isCrossHomeDrop(fromHome: ToolChestSource, toHome: ToolChestSource): boolean {
  return fromHome !== toHome;
}

/** True only when a set drag reorders another set inside the same home. */
export function canReorderSet(source: SetDragSource, target: DropTarget): boolean {
  return target.kind === "set" && source.home === target.home && source.setId !== target.setId;
}

/**
 * Resolves the before-set id for a set drop based on the pointer's vertical
 * position relative to the hovered set row (top half inserts before, bottom
 * half inserts after that row).
 */
export function setReorderBeforeId(
  sourceSetId: string,
  targetSetId: string,
  orderedSetIds: readonly string[],
  pointerAfter: boolean,
): string | null {
  const without = orderedSetIds.filter((id) => id !== sourceSetId);
  const targetIndex = without.indexOf(targetSetId);
  if (targetIndex < 0) return null;
  return pointerAfter ? (without[targetIndex + 1] ?? null) : targetSetId;
}

/** True only when a subgroup drag reorders another subgroup in the same set. */
export function canReorderGroup(source: GroupDragSource, target: DropTarget): boolean {
  return (
    source.home === target.home &&
    source.setId === target.setId &&
    target.kind === "group" &&
    Boolean(target.groupId) &&
    source.groupId !== target.groupId
  );
}

export function groupReorderBeforeId(
  sourceGroupId: string,
  targetGroupId: string,
  orderedGroupIds: readonly string[],
  pointerAfter: boolean,
): string | null {
  const without = orderedGroupIds.filter((id) => id !== sourceGroupId);
  const targetIndex = without.indexOf(targetGroupId);
  if (targetIndex < 0) return null;
  return pointerAfter ? (without[targetIndex + 1] ?? null) : targetGroupId;
}

/** Target subgroup for a file drop; a surface uses the current filter when it is a group. */
export function fileDropGroupId(
  target: DropTarget,
  currentGroupFilter: string | null | undefined,
): string | null {
  if (target.kind === "surface") {
    if (!currentGroupFilter || currentGroupFilter === "__ungrouped") return null;
    return currentGroupFilter;
  }
  return target.groupId;
}

/** True when the drop target is legal for the source kind. */
export function canDropManagerSource(source: ManagerDragSource, target: DropTarget): boolean {
  if (source.kind === "tools") {
    if (target.kind === "tool" && source.toolIds.includes(target.beforeToolId ?? "")) {
      return false;
    }
    if (target.kind === "surface") return false;
    return true;
  }
  if (source.kind === "set") return target.kind === "set" && canReorderSet(source, target);
  return canReorderGroup(source, target);
}
