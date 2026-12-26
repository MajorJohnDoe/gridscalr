import { spaceParentMap } from "../../../model/spaces";
import type { Space, SpaceKind } from "../../../model/types";
import { spaceTree } from "../../spaces";

/**
 * Pure Utrymmen tree helpers for the takeoff workspace: search keeps matching
 * nodes plus their ancestors, expansion is a session-only id set, and the
 * default selection/context is deterministic. No DOM, store or i18n here.
 */

export interface TakeoffSpaceTreeRow {
  space: Space;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

/** Pseudo tree id for an unsaved new-space draft row. */
export const SPACE_DRAFT_TREE_ID = "__space_draft__";

export interface TakeoffSpaceTreeOptions {
  query?: string;
  expanded?: ReadonlySet<string>;
  /** Optional localized kind label, so search matches the visible kind text. */
  kindLabel?: (kind: SpaceKind) => string;
}

function childrenByParent(spaces: readonly Space[]): Map<string, string[]> {
  const parentOf = spaceParentMap(spaces);
  const children = new Map<string, string[]>();
  for (const space of spaces) {
    const parent = parentOf.get(space.id) ?? null;
    if (!parent) continue;
    const list = children.get(parent) ?? [];
    list.push(space.id);
    children.set(parent, list);
  }
  return children;
}

/** Every space id that currently has one or more children. */
export function spaceParentIds(spaces: readonly Space[]): Set<string> {
  return new Set(childrenByParent(spaces).keys());
}

/** Ancestor ids of one space, nearest parent first; invalid/cycle links stop. */
export function spaceTreeAncestorIds(spaces: readonly Space[], spaceId: string): string[] {
  const parentOf = spaceParentMap(spaces);
  const ancestors: string[] = [];
  const seen = new Set<string>([spaceId]);
  let current = parentOf.get(spaceId) ?? null;
  while (current && !seen.has(current)) {
    seen.add(current);
    ancestors.push(current);
    current = parentOf.get(current) ?? null;
  }
  return ancestors;
}

/** Expanded set with the space's ancestors added (search/deep-link reveal). */
export function expandSpaceAncestors(
  expanded: ReadonlySet<string> | null | undefined,
  spaces: readonly Space[],
  spaceId: string,
): Set<string> {
  const next = new Set(expanded ?? []);
  for (const id of spaceTreeAncestorIds(spaces, spaceId)) next.add(id);
  return next;
}

/** Initial session expansion: every parent node, matching the prototype tree. */
export function defaultExpandedSpaceIds(spaces: readonly Space[]): Set<string> {
  return spaceParentIds(spaces);
}

/** First room/zone in tree order, falling back to the first space, or null. */
export function defaultSelectedSpaceId(spaces: readonly Space[]): string | null {
  const nodes = spaceTree(spaces);
  const leaf = nodes.find((node) => node.space.kind === "room" || node.space.kind === "zone");
  return leaf?.space.id ?? nodes[0]?.space.id ?? null;
}

/** Keeps a live selected id, otherwise returns the deterministic default. */
export function resolveSpaceSelection(
  spaces: readonly Space[],
  selectedId: unknown,
): string | null {
  const id = typeof selectedId === "string" ? selectedId.trim() : "";
  if (id && spaces.some((space) => space.id === id)) return id;
  return defaultSelectedSpaceId(spaces);
}

/**
 * Context for "+ New space": under the selected floor/building, or as a
 * sibling room under the selected room/zone's parent, else a root new space.
 */
export function newSpaceDraftContext(
  spaces: readonly Space[],
  selectedId: unknown,
): { kind: SpaceKind; parentId: string } {
  const id = typeof selectedId === "string" ? selectedId.trim() : "";
  const selected = id ? spaces.find((space) => space.id === id) : undefined;
  if (!selected) {
    return { kind: spaces.length ? "room" : "building", parentId: "" };
  }
  if (selected.kind === "building" || selected.kind === "floor") {
    return { kind: "room", parentId: selected.id };
  }
  const parentId = selected.parentId?.trim() ?? "";
  return {
    kind: "room",
    parentId: parentId && spaces.some((space) => space.id === parentId) ? parentId : "",
  };
}

export function spaceMatchesQuery(
  space: Space,
  query: string,
  kindLabel?: (kind: SpaceKind) => string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystacks = [space.name, space.number ?? "", kindLabel?.(space.kind) ?? space.kind];
  return haystacks.some((value) => value.toLowerCase().includes(needle));
}

/**
 * Rows to show in the tree: without a query, the expanded part of the tree;
 * with a query, every matching node plus all ancestors, expanded so search
 * matches stay visible inside their building/floor.
 */
export function visibleSpaceTree(
  spaces: readonly Space[],
  options: TakeoffSpaceTreeOptions = {},
): TakeoffSpaceTreeRow[] {
  const nodes = spaceTree(spaces);
  const parentOf = spaceParentMap(spaces);
  const parentIds = spaceParentIds(spaces);
  const query = options.query?.trim().toLowerCase() ?? "";
  if (!query) {
    const expanded = options.expanded ?? new Set<string>();
    const visible = new Set<string>();
    const rows: TakeoffSpaceTreeRow[] = [];
    // spaceTree is depth-first; a parent is always seen before its children.
    for (const node of nodes) {
      const directParent = parentOf.get(node.space.id) ?? null;
      if (directParent && (!visible.has(directParent) || !expanded.has(directParent))) {
        continue;
      }
      visible.add(node.space.id);
      rows.push({
        space: node.space,
        depth: node.depth,
        hasChildren: parentIds.has(node.space.id),
        expanded: expanded.has(node.space.id),
      });
    }
    return rows;
  }
  const matches = new Set(
    nodes
      .filter((node) => spaceMatchesQuery(node.space, query, options.kindLabel))
      .map((node) => node.space.id),
  );
  const keep = new Set<string>();
  for (const id of matches) {
    keep.add(id);
    for (const ancestor of spaceTreeAncestorIds(spaces, id)) keep.add(ancestor);
  }
  const parentsWithKeptChildren = new Set<string>();
  for (const id of keep) {
    const parent = spaceTreeAncestorIds(spaces, id)[0];
    if (parent && keep.has(parent)) parentsWithKeptChildren.add(parent);
  }
  return nodes
    .filter((node) => keep.has(node.space.id))
    .map((node) => ({
      space: node.space,
      depth: node.depth,
      hasChildren: parentIds.has(node.space.id),
      expanded: parentsWithKeptChildren.has(node.space.id),
    }));
}
