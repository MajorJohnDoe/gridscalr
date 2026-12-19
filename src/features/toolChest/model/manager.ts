import type { ToolChestTool, ToolSet, ToolType } from "../../../model/types";
export { exampleRows, type ManagerExampleRow } from "./managerExamples";
import { orderedGroups, UNGROUPED_GROUP_FILTER } from "./groups";

/**
 * Pure manager view rules for Hantera verktygslådan: filter tree, search,
 * type/favourite filters, sorting, grouped sections, selection ranges and the
 * canonical unchanged-empty/example state data. No DOM, storage or locale
 * lookups live here.
 */

export type ManagerTab = "library" | "exchange" | "package" | "storage" | "help";
export type ManagerView = "grid" | "table";
export type ManagerSort = "manual" | "name" | "updated" | "type";
export type ManagerTypeFilter = ToolType | "all";
/** `"all"`, a real group id, or `"__ungrouped"`. */
export type ManagerGroupFilter = "all" | typeof UNGROUPED_GROUP_FILTER | string;

export interface ManagerState {
  tab: ManagerTab;
  selectedHome: "project" | "local";
  selectedSetId: string | null;
  groupFilter: ManagerGroupFilter;
  expandedSets: Set<string>;
  collapsedGroups: Set<string>;
  selectedToolIds: Set<string>;
  anchorToolId: string | null;
  leadToolId: string | null;
  search: string;
  typeFilter: ManagerTypeFilter;
  favouritesOnly: boolean;
  view: ManagerView;
  sort: ManagerSort;
  importHome: "project" | "local";
}

export function createManagerState(): ManagerState {
  return {
    tab: "library",
    selectedHome: "project",
    selectedSetId: null,
    groupFilter: "all",
    expandedSets: new Set<string>(),
    collapsedGroups: new Set<string>(),
    selectedToolIds: new Set<string>(),
    anchorToolId: null,
    leadToolId: null,
    search: "",
    typeFilter: "all",
    favouritesOnly: false,
    view: "grid",
    sort: "manual",
    importHome: "project",
  };
}

export interface ManagerGroupSection {
  /** Group id, `"__ungrouped"`, or null for the flat no-subgroup list. */
  id: string | null;
  /** True for the single flat list when the set has no real subgroups. */
  isFlat: boolean;
  /** True for the synthetic "Utan underkategori" section. */
  isUngrouped: boolean;
  tools: ToolChestTool[];
}

export interface ManagerFilters {
  search: string;
  typeFilter: ManagerTypeFilter;
  favouritesOnly: boolean;
  sort: ManagerSort;
  groupFilter: ManagerGroupFilter;
}

export function filtersFromState(state: ManagerState): ManagerFilters {
  return {
    search: state.search,
    typeFilter: state.typeFilter,
    favouritesOnly: state.favouritesOnly,
    sort: state.sort,
    groupFilter: state.groupFilter,
  };
}

export function normalizeGroupFilter(set: ToolSet, filter: ManagerGroupFilter): ManagerGroupFilter {
  if (filter === "all") return "all";
  if (filter === UNGROUPED_GROUP_FILTER) {
    return set.tools.some((tool) => !tool.groupId) ? UNGROUPED_GROUP_FILTER : "all";
  }
  return (set.groups ?? []).some((group) => group.id === filter) ? filter : "all";
}

export function normalizeTypeFilter(set: ToolSet, filter: ManagerTypeFilter): ManagerTypeFilter {
  if (filter === "all") return "all";
  return set.tools.some((tool) => tool.type === filter) ? filter : "all";
}

export function toolMatchesFilters(tool: ToolChestTool, filters: ManagerFilters): boolean {
  if (filters.favouritesOnly && !tool.favorite) return false;
  if (filters.typeFilter !== "all" && tool.type !== filters.typeFilter) return false;
  const query = filters.search.trim().toLowerCase();
  if (!query) return true;
  const haystack = `${tool.name} ${(tool.tags ?? []).join(" ")}`.toLowerCase();
  return haystack.includes(query);
}

export function sortTools(tools: readonly ToolChestTool[], sort: ManagerSort): ToolChestTool[] {
  const list = [...tools];
  if (sort === "name") {
    list.sort((left, right) =>
      left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
    );
  } else if (sort === "updated") {
    list.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  } else if (sort === "type") {
    list.sort(
      (left, right) =>
        left.type.localeCompare(right.type) ||
        left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
    );
  }
  return list;
}

export function hasActiveQuery(filters: ManagerFilters): boolean {
  return Boolean(filters.search.trim()) || filters.favouritesOnly || filters.typeFilter !== "all";
}

/**
 * Grouped sections for the gallery/table: real groups in stored order, the
 * synthetic "Utan underkategori" section when ungrouped tools exist or it is
 * the active filter, or one flat section when the set has no subgroups.
 * During a search/filter empty groups are hidden; normally an empty group is
 * still returned so it shows a drop hint.
 */
export function visibleGroupSections(set: ToolSet, raw: ManagerFilters): ManagerGroupSection[] {
  const filters: ManagerFilters = {
    ...raw,
    groupFilter: normalizeGroupFilter(set, raw.groupFilter),
    typeFilter: normalizeTypeFilter(set, raw.typeFilter),
  };
  const querying = hasActiveQuery(filters);
  const groups = orderedGroups(set.groups);
  const out: ManagerGroupSection[] = [];
  if (!groups.length) {
    const tools = sortTools(
      set.tools.filter((tool) => toolMatchesFilters(tool, filters)),
      filters.sort,
    );
    if (!querying || tools.length) {
      out.push({ id: null, isFlat: true, isUngrouped: false, tools });
    }
    return out;
  }
  for (const group of groups) {
    if (filters.groupFilter !== "all" && filters.groupFilter !== group.id) continue;
    const tools = sortTools(
      set.tools.filter((tool) => tool.groupId === group.id && toolMatchesFilters(tool, filters)),
      filters.sort,
    );
    if (querying && !tools.length) continue;
    out.push({ id: group.id, isFlat: false, isUngrouped: false, tools });
  }
  if (filters.groupFilter === "all" || filters.groupFilter === UNGROUPED_GROUP_FILTER) {
    const tools = sortTools(
      set.tools.filter((tool) => !tool.groupId && toolMatchesFilters(tool, filters)),
      filters.sort,
    );
    if (tools.length || (filters.groupFilter === UNGROUPED_GROUP_FILTER && !querying)) {
      out.push({ id: UNGROUPED_GROUP_FILTER, isFlat: false, isUngrouped: true, tools });
    }
  }
  return out;
}

/** Visible tools in display order (gallery/table row order). */
export function visibleOrderedTools(set: ToolSet, filters: ManagerFilters): ToolChestTool[] {
  return visibleGroupSections(set, filters).flatMap((section) => section.tools);
}

export function visibleOrderedToolIds(set: ToolSet, filters: ManagerFilters): string[] {
  return visibleOrderedTools(set, filters).map((tool) => tool.id);
}

export function typesPresent(set: ToolSet): ToolType[] {
  return [...new Set(set.tools.map((tool) => tool.type))];
}

export function visibleSelectionCount(set: ToolSet, filters: ManagerFilters): number {
  return visibleOrderedTools(set, filters).length;
}

export interface SelectionUpdate {
  selected: Set<string>;
  anchor: string | null;
  lead: string | null;
}

/**
 * Selection by checkbox or Shift range. A range adds every visible tool from
 * the anchor to the clicked tool (inclusive) without clearing an existing
 * selection, matching standard file-list behaviour; a replace click selects
 * only one tool. `lead` is the most recently clicked row shown as the lead
 * row in the multi-selection inspector.
 */
export function updateToolSelection(
  current: { selected: ReadonlySet<string>; anchor: string | null; lead: string | null },
  visibleIds: readonly string[],
  toolId: string,
  options: { range?: boolean; toggle?: boolean } = {},
): SelectionUpdate {
  const selected = new Set(current.selected);
  if (options.range && current.anchor && visibleIds.includes(current.anchor)) {
    const from = visibleIds.indexOf(current.anchor);
    const to = visibleIds.indexOf(toolId);
    if (to >= 0) {
      const [start, end] = from <= to ? [from, to] : [to, from];
      for (let index = start; index <= end; index += 1) selected.add(visibleIds[index]);
      return { selected, anchor: options.toggle ? toolId : current.anchor, lead: toolId };
    }
  }
  if (options.toggle) {
    if (selected.has(toolId)) {
      selected.delete(toolId);
      const lead =
        current.lead === toolId || !selected.has(current.lead ?? "")
          ? (selected.values().next().value ?? null)
          : current.lead;
      return { selected, anchor: toolId, lead };
    }
    selected.add(toolId);
    return { selected, anchor: toolId, lead: toolId };
  }
  return { selected: new Set([toolId]), anchor: toolId, lead: toolId };
}

export function selectAllVisible(
  visibleIds: readonly string[],
  selected: boolean,
): { selected: Set<string>; anchor: string | null; lead: string | null } {
  return {
    selected: selected ? new Set(visibleIds) : new Set<string>(),
    anchor: selected ? (visibleIds[0] ?? null) : null,
    lead: selected ? (visibleIds[0] ?? null) : null,
  };
}

/** Keeps the lead row in the selected set; returns the lead tool or null. */
export function leadTool(set: ToolSet, state: ManagerState): ToolChestTool | null {
  if (!state.leadToolId || !state.selectedToolIds.has(state.leadToolId)) return null;
  return set.tools.find((tool) => tool.id === state.leadToolId) ?? null;
}

/** The tree's child rows for one set: real groups plus optional ungrouped. */
export interface TreeChildItem {
  groupId: string;
  count: number;
  isUngrouped: boolean;
}

export function treeChildItems(set: ToolSet): TreeChildItem[] {
  const items: TreeChildItem[] = orderedGroups(set.groups).map((group) => ({
    groupId: group.id,
    count: set.tools.filter((tool) => tool.groupId === group.id).length,
    isUngrouped: false,
  }));
  const ungrouped = set.tools.filter((tool) => !tool.groupId).length;
  if (ungrouped) {
    items.push({ groupId: UNGROUPED_GROUP_FILTER, count: ungrouped, isUngrouped: true });
  }
  return items;
}

export function toolSizeBytes(tool: ToolChestTool): number {
  try {
    return new TextEncoder().encode(JSON.stringify(tool)).byteLength;
  } catch {
    return 0;
  }
}

export function toolDimensionsLabel(tool: ToolChestTool): string {
  const width = tool.payload?.widthPt;
  const height = tool.payload?.heightPt;
  if (typeof width !== "number" || typeof height !== "number") return "";
  const round = (value: number) => String(Math.round(value * 100) / 100);
  return `${round(width)} × ${round(height)} pt`;
}
