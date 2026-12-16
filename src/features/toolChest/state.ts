import { formatDate } from "../../i18n/format";
import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ToolChestTool, ToolSet } from "../../model/types";
import { store } from "../../state/store";
import {
  ensureToolChest,
  findToolSet,
  projectToolSets,
  removeProjectToolSet,
  removeToolSet,
  upsertToolSet,
} from "./model/apply";
import {
  copySetPlan,
  duplicateSetPlan,
  findCopyConflict,
  resolveConflictName,
  type CopyConflictChoice,
} from "./model/copyPlan";
import { createToolSet, moveSetOrder, type NewToolSetInput } from "./model/set";
import {
  DEFAULT_SOURCE_SELECTION,
  type SourceSelection,
  type ToolChestSource,
} from "./model/sourceFilter";
import { starterToolSet } from "./model/starters";
import type { TokenValues } from "./model/tokens";
import { loadDisplayName, loadLocalToolSets, saveLocalToolSets } from "./io/localLibrary";
import { setToolChestSidebarCollapsed, toolChestSidebarCollapsed } from "./uiHost";

/**
 * Tool Chest state and homes: panel/source/selection state, the project
 * sets (schema 30) and the app-local computer library, set CRUD, reorder,
 * duplicate and explicit cross-home copies. UI modules render and dialog;
 * this module owns the decisions and the writes. Project writes go through
 * the pure model in `model/apply.ts` inside one store mutation (one undo
 * step); local writes go through the app-local library. Tool-level writes
 * live in `tools.ts`, placement in `placing.ts`, exchange flows in
 * `flows.ts`.
 */

export type ToolChestSetSelection =
  | { kind: "set"; source: ToolChestSource; setId: string }
  | { kind: "starter" }
  | { kind: "system" }
  | { kind: "favourites" }
  | { kind: "recent" };

export interface ArmedTool {
  source: ToolChestSource | "starter";
  setId: string;
  tool: ToolChestTool;
  repeat: boolean;
  /** Name entered at arm time for `{user}` when no display name is stored. */
  userOverride?: string;
}

export interface ToolChestState {
  sources: SourceSelection;
  selection: ToolChestSetSelection;
  search: string;
  armed: ArmedTool | null;
  recent: Array<{ source: ToolChestSource | "starter"; setId: string; toolId: string }>;
}

export const state: ToolChestState = {
  sources: { ...DEFAULT_SOURCE_SELECTION },
  selection: { kind: "starter" },
  search: "",
  armed: null,
  recent: [],
};

let previousLeftTab: string = "pages";

export function nowIso(): string {
  return new Date().toISOString();
}

export function getToolChestState(): ToolChestState {
  return state;
}

export function currentTokenValues(userOverride?: string): TokenValues {
  const now = new Date();
  return {
    user: userOverride ?? loadDisplayName(),
    date: formatDate(now),
    time: formatDate(now, { hour: "2-digit", minute: "2-digit" }),
  };
}

/* ---------------- Panel open/close and selection ---------------- */

export function isToolChestPanelOpen(): boolean {
  return store.ui.leftTab === "toolchest" && !toolChestSidebarCollapsed();
}

export function openToolChestPanel(): void {
  previousLeftTab = store.ui.leftTab === "toolchest" ? previousLeftTab : store.ui.leftTab;
  store.setLeftTab("toolchest");
  setToolChestSidebarCollapsed(false);
}

export function closeToolChestPanel(): void {
  setToolChestSidebarCollapsed(true);
}

export function toggleToolChestPanel(): void {
  if (isToolChestPanelOpen()) closeToolChestPanel();
  else openToolChestPanel();
}

export function setToolChestSources(sources: SourceSelection): void {
  state.sources = { ...sources };
}

export function selectToolChestSet(selection: ToolChestSetSelection): void {
  state.selection = selection;
}

export function setToolChestSearch(query: string): void {
  state.search = query;
}

export function clearToolChestRecent(): void {
  state.recent = [];
}

/* ---------------- Homes ---------------- */

export function getProjectToolSets(): ToolSet[] {
  const project = store.project;
  return project ? structuredClone(projectToolSets(project)) : [];
}

export function getLocalToolSets(): ToolSet[] {
  return loadLocalToolSets();
}

function persistLocalSets(sets: ToolSet[]): boolean {
  return saveLocalToolSets(sets);
}

export function setsForHome(home: ToolChestSource): ToolSet[] {
  return home === "project" ? getProjectToolSets() : getLocalToolSets();
}

export function withHomeSets<T>(home: ToolChestSource, apply: (sets: ToolSet[]) => T): T {
  if (home === "local") {
    const sets = loadLocalToolSets();
    const result = apply(sets);
    persistLocalSets(sets);
    return result;
  }
  const project = store.project;
  if (!project) throw new Error(t("toolChest.importFailed"));
  let result!: T;
  store.mutate((next) => {
    result = apply(ensureToolChest(next).sets);
  }, "change");
  return result;
}

export function createSetForHome(
  home: ToolChestSource,
  input: Omit<NewToolSetInput, "id" | "now">,
): ToolSet {
  const existing = setsForHome(home);
  const set = createToolSet({ ...input, id: makeId("toolset"), now: nowIso() }, existing.length);
  withHomeSets(home, (sets) => upsertToolSet(sets, set));
  selectToolChestSet({ kind: "set", source: home, setId: set.id });
  return set;
}

export function updateSetForHome(
  home: ToolChestSource,
  setId: string,
  patch: Partial<Pick<ToolSet, "name" | "icon" | "color" | "tags" | "description">>,
): void {
  withHomeSets(home, (sets) => {
    const set = findToolSet(sets, setId);
    if (!set) return;
    if (patch.name !== undefined) set.name = patch.name.trim();
    if (patch.icon !== undefined) set.icon = patch.icon;
    if (patch.color !== undefined) {
      if (patch.color) set.color = patch.color;
      else delete set.color;
    }
    if (patch.tags !== undefined) set.tags = [...patch.tags];
    if (patch.description !== undefined) {
      if (patch.description.trim()) set.description = patch.description.trim();
      else delete set.description;
    }
    set.revision += 1;
    set.updatedAt = nowIso();
  });
}

export function deleteSetForHome(home: ToolChestSource, setId: string): ToolSet | null {
  const existing = findToolSet(setsForHome(home), setId);
  if (!existing) return null;
  if (home === "local") {
    withHomeSets(home, (sets) => removeToolSet(sets, setId));
  } else {
    store.mutate((next) => {
      removeProjectToolSet(next, setId);
    }, "change");
  }
  if (state.selection.kind === "set" && state.selection.setId === setId) {
    selectToolChestSet({ kind: "starter" });
  }
  return existing;
}

export function duplicateSetForHome(home: ToolChestSource, setId: string): ToolSet | null {
  const source = findToolSet(setsForHome(home), setId);
  if (!source) return null;
  const plan = duplicateSetPlan(source, {
    newSetId: makeId("toolset"),
    createId: (prefix) => makeId(prefix),
    now: nowIso(),
    takenNames: new Set(setsForHome(home).map((set) => set.name)),
  });
  withHomeSets(home, (sets) => upsertToolSet(sets, plan.set));
  selectToolChestSet({ kind: "set", source: home, setId: plan.set.id });
  return plan.set;
}

export function reorderSetForHome(home: ToolChestSource, setId: string, step: number): void {
  withHomeSets(home, (sets) => {
    const moved = moveSetOrder(sets, setId, step);
    sets.length = 0;
    sets.push(...moved);
  });
}

/**
 * Explicit deep copy between homes (or a same-home import). The caller has
 * already resolved any conflict choice; the original is never touched.
 */
export function copySetToHome(options: {
  fromHome: ToolChestSource | "starter";
  setId: string;
  toHome: ToolChestSource;
  choice?: CopyConflictChoice;
  exportedAt?: string;
}): ToolSet | null {
  const source =
    options.fromHome === "starter"
      ? starterToolSet()
      : findToolSet(setsForHome(options.fromHome), options.setId);
  if (!source) return null;
  const targets = setsForHome(options.toHome);
  const plan = copySetPlan(source, {
    fromStore: options.fromHome,
    newSetId: makeId("toolset"),
    createId: (prefix) => makeId(prefix),
    now: nowIso(),
    exportedAt: options.exportedAt,
  });
  const conflict = findCopyConflict(plan.set, targets);
  if (conflict) {
    if (options.choice === "skip") return null;
    if (options.choice === "replace") {
      plan.set.id = conflict.existing.id;
      plan.set.name = conflict.existing.name;
      withHomeSets(options.toHome, (sets) => upsertToolSet(sets, plan.set));
      return plan.set;
    }
    plan.set.name = resolveConflictName(plan.set.name, targets, "copy");
  }
  withHomeSets(options.toHome, (sets) => upsertToolSet(sets, plan.set));
  return plan.set;
}

export function makeStarterOwn(home: ToolChestSource): ToolSet | null {
  const set = copySetToHome({
    fromHome: "starter",
    setId: "starter.start",
    toHome: home,
    choice: "copy",
  });
  if (set) selectToolChestSet({ kind: "set", source: home, setId: set.id });
  return set;
}

/** Repaints the rail button state after controller changes the host owns. */
export function refreshToolChestRailButton(): void {
  const btn = document.querySelector<HTMLButtonElement>("[data-toolchest-btn]");
  if (!btn) return;
  const open = isToolChestPanelOpen();
  btn.classList.toggle("is-active", open);
  btn.setAttribute("aria-pressed", String(open));
}
