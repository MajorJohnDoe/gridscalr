import type { ToolChestTool, ToolSet } from "../../../model/types";
import { orderedSets } from "./set";
import { TOOL_TYPE_META } from "./tool";

/**
 * Source multi-select and search: pure filtering over already-loaded sets.
 * Toggling a source only changes what the panel shows — it never reads
 * files, writes the project or reorders anything.
 */

export type ToolChestSource = "project" | "local";

export interface SourceSelection {
  project: boolean;
  local: boolean;
}

export const DEFAULT_SOURCE_SELECTION: SourceSelection = { project: true, local: true };

export interface ToolSearchHit {
  source: ToolChestSource;
  set: ToolSet;
  tool: ToolChestTool;
}

/** Keeps at least one source active: both-off keeps the previous selection. */
export function normalizeSourceSelection(
  selection: SourceSelection,
  previous?: SourceSelection,
): SourceSelection {
  if (selection.project || selection.local) {
    return { project: selection.project, local: selection.local };
  }
  if (previous && (previous.project || previous.local)) return { ...previous };
  return { ...DEFAULT_SOURCE_SELECTION };
}

function normalizedQuery(query: string): string {
  return query.trim().toLowerCase();
}

/** A tool matches on its name, tags or type word; its set matches on name/tags too. */
export function toolMatchesSearch(
  set: ToolSet,
  tool: ToolChestTool,
  query: string,
  typeWord: (type: ToolChestTool["type"]) => string,
): boolean {
  const needle = normalizedQuery(query);
  if (!needle) return true;
  const haystacks = [
    tool.name,
    ...tool.tags,
    typeWord(tool.type),
    TOOL_TYPE_META[tool.type].labelKey,
    set.name,
    ...set.tags,
  ];
  return haystacks.some((entry) => entry.toLowerCase().includes(needle));
}

export function setsForSource(
  selection: SourceSelection,
  projectSets: readonly ToolSet[],
  localSets: readonly ToolSet[],
): Array<{ source: ToolChestSource; set: ToolSet }> {
  const result: Array<{ source: ToolChestSource; set: ToolSet }> = [];
  if (selection.project) {
    for (const set of orderedSets(projectSets)) result.push({ source: "project", set });
  }
  if (selection.local) {
    for (const set of orderedSets(localSets)) result.push({ source: "local", set });
  }
  return result;
}

/** Search hits grouped by source, project first — the panel renders the groups as-is. */
export function searchTools(
  selection: SourceSelection,
  projectSets: readonly ToolSet[],
  localSets: readonly ToolSet[],
  query: string,
  typeWord: (type: ToolChestTool["type"]) => string,
): { project: ToolSearchHit[]; local: ToolSearchHit[] } {
  const grouped: { project: ToolSearchHit[]; local: ToolSearchHit[] } = { project: [], local: [] };
  if (!normalizedQuery(query)) return grouped;
  const collect = (source: ToolChestSource, sets: readonly ToolSet[]) => {
    for (const set of orderedSets(sets)) {
      for (const tool of set.tools) {
        if (toolMatchesSearch(set, tool, query, typeWord)) {
          grouped[source].push({ source, set, tool });
        }
      }
    }
  };
  if (selection.project) collect("project", projectSets);
  if (selection.local) collect("local", localSets);
  return grouped;
}

export function sourceSelectionLabel(selection: SourceSelection): "both" | "project" | "local" {
  if (selection.project && !selection.local) return "project";
  if (selection.local && !selection.project) return "local";
  return "both";
}

/** Favourite tools across the enabled sources, in set order. */
export function favouriteTools(
  selection: SourceSelection,
  projectSets: readonly ToolSet[],
  localSets: readonly ToolSet[],
): ToolSearchHit[] {
  const hits: ToolSearchHit[] = [];
  const collect = (source: ToolChestSource, sets: readonly ToolSet[]) => {
    for (const set of orderedSets(sets)) {
      for (const tool of set.tools) {
        if (tool.favorite) hits.push({ source, set, tool });
      }
    }
  };
  if (selection.project) collect("project", projectSets);
  if (selection.local) collect("local", localSets);
  return hits;
}
