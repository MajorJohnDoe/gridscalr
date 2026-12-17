import { formatDate } from "../../i18n/format";
import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ContentResource, ToolSet } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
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
  normalizeSourceSelection,
  setsForSource,
  type SourceSelection,
  type ToolChestSource,
} from "./model/sourceFilter";
import { setToolChestActiveSet } from "../../state/toolChestSession";
import type { TokenValues } from "./model/tokens";
import {
  getLocalLibraryResources,
  loadDisplayName,
  loadLocalToolSets,
  mutateLocalLibrary,
  onLocalLibraryError,
  TOOL_CHEST_LIBRARY_LIMIT,
  type LocalLibrarySaveFailure,
} from "./io/localLibrary";
import type { ArmedTool } from "./model/armed";
import { addProjectResources, resourcesForSetInHome } from "./model/homeResources";
import { planResourceGc } from "./model/resources";
import { setToolChestSidebarCollapsed, toolChestSidebarCollapsed } from "./uiHost";

/**
 * Tool Chest state and homes: panel/source/selection state, project sets
 * (schema 30), the app-local computer library, set CRUD and cross-home
 * copies. Project writes are one store mutation; local writes are app-local.
 */

export type ToolChestSetSelection =
  | { kind: "set"; source: ToolChestSource; setId: string }
  | { kind: "favourites" }
  | { kind: "recent" };

export type { ArmedBaseline, ArmedTool } from "./model/armed";

export interface ToolChestState {
  sources: SourceSelection;
  selection: ToolChestSetSelection;
  search: string;
  armed: ArmedTool | null;
  recent: Array<{ source: ToolChestSource; setId: string; toolId: string }>;
}

export const state: ToolChestState = {
  sources: { ...DEFAULT_SOURCE_SELECTION },
  // Empty id is unset: render adopts the first active own set or shows guidance.
  selection: { kind: "set", source: "project", setId: "" },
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

function assignSelection(selection: ToolChestSetSelection): ToolChestSetSelection {
  state.selection = selection;
  setToolChestActiveSet(
    selection.kind === "set" && selection.setId
      ? { source: selection.source, setId: selection.setId }
      : null,
  );
  return selection;
}

export function defaultToolChestSelection(
  projectSets: readonly ToolSet[] = getProjectToolSets(),
  localSets: readonly ToolSet[] = getLocalToolSets(),
): ToolChestSetSelection {
  const first = setsForSource(state.sources, projectSets, localSets)[0];
  return first
    ? { kind: "set", source: first.source, setId: first.set.id }
    : { kind: "set", source: state.sources.project ? "project" : "local", setId: "" };
}

export function ensureToolChestSelection(
  projectSets: readonly ToolSet[] = getProjectToolSets(),
  localSets: readonly ToolSet[] = getLocalToolSets(),
): ToolChestSetSelection {
  const current = state.selection;
  if (current.kind !== "set") return current;
  const homeSets = current.source === "project" ? projectSets : localSets;
  if (
    current.setId &&
    state.sources[current.source] &&
    homeSets.some((set) => set.id === current.setId)
  ) {
    setToolChestActiveSet({ source: current.source, setId: current.setId });
    return current;
  }
  return assignSelection(defaultToolChestSelection(projectSets, localSets));
}

export function setToolChestSources(sources: SourceSelection): void {
  state.sources = normalizeSourceSelection(sources, state.sources);
  ensureToolChestSelection();
}

export function selectToolChestSet(selection: ToolChestSetSelection): void {
  assignSelection(selection);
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

export function setsForHome(home: ToolChestSource): ToolSet[] {
  return home === "project" ? getProjectToolSets() : getLocalToolSets();
}

export type HomeWriteFailure = LocalLibrarySaveFailure | "project";
export type HomeWriteResult<T> = { ok: true; value: T } | { ok: false; reason: HomeWriteFailure };

export function toolChestWriteFailureMessage(reason: HomeWriteFailure): string {
  if (reason === "limit") {
    return t("toolChest.localLimit", { limit: TOOL_CHEST_LIBRARY_LIMIT });
  }
  if (reason === "storage") return t("toolChest.localStorageFailed");
  if (reason === "quota") return t("toolChest.localQuota");
  if (reason === "setBudget") return t("toolChest.localSetBudget");
  if (reason === "storeBudget") return t("toolChest.localStoreBudget");
  if (reason === "unavailable") return t("toolChest.localUnavailable");
  if (reason === "corrupt") return t("toolChest.localCorrupt");
  return t("toolChest.projectRequired");
}

export function reportToolChestWriteFailure(reason: HomeWriteFailure): void {
  toast(toolChestWriteFailureMessage(reason), "warning");
}

export function withHomeSets<T>(
  home: ToolChestSource,
  apply: (sets: ToolSet[]) => T,
  resources: readonly ContentResource[] = [],
): HomeWriteResult<T> {
  if (home === "local") {
    const sets = loadLocalToolSets();
    const value = apply(sets);
    const existing = getLocalLibraryResources();
    const gc = planResourceGc({ sets, resources: [...existing, ...resources] });
    const saved = mutateLocalLibrary({
      sets,
      ...(resources.length ? { addResources: resources } : {}),
      ...(gc.unusedHashes.length ? { removeResourceHashes: gc.unusedHashes } : {}),
    });
    return saved.ok ? { ok: true, value } : { ok: false, reason: saved.reason };
  }
  const project = store.project;
  if (!project) return { ok: false, reason: "project" };
  let value!: T;
  store.mutate((next) => {
    value = apply(ensureToolChest(next).sets);
    if (resources.length) addProjectResources(next, resources, () => makeId("img"));
  }, "change");
  return { ok: true, value };
}

export function createSetForHome(
  home: ToolChestSource,
  input: Omit<NewToolSetInput, "id" | "now">,
): ToolSet | null {
  const existing = setsForHome(home);
  const set = createToolSet({ ...input, id: makeId("toolset"), now: nowIso() }, existing.length);
  const result = withHomeSets(home, (sets) => upsertToolSet(sets, set));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return null;
  }
  selectToolChestSet({ kind: "set", source: home, setId: set.id });
  return set;
}

export function updateSetForHome(
  home: ToolChestSource,
  setId: string,
  patch: Partial<Pick<ToolSet, "name" | "icon" | "color" | "tags" | "description">>,
): boolean {
  const result = withHomeSets(home, (sets) => {
    const set = findToolSet(sets, setId);
    if (!set) return false;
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
    return true;
  });
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return false;
  }
  return result.value;
}

export function deleteSetForHome(home: ToolChestSource, setId: string): ToolSet | null {
  const existing = findToolSet(setsForHome(home), setId);
  if (!existing) return null;
  if (home === "local") {
    const result = withHomeSets(home, (sets) => removeToolSet(sets, setId));
    if (!result.ok) {
      reportToolChestWriteFailure(result.reason);
      return null;
    }
  } else {
    store.mutate((next) => {
      removeProjectToolSet(next, setId);
    }, "change");
  }
  if (state.selection.kind === "set" && state.selection.setId === setId) {
    assignSelection(defaultToolChestSelection());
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
  const result = withHomeSets(home, (sets) => upsertToolSet(sets, plan.set));
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return null;
  }
  selectToolChestSet({ kind: "set", source: home, setId: plan.set.id });
  return plan.set;
}

export function reorderSetForHome(home: ToolChestSource, setId: string, step: number): void {
  const result = withHomeSets(home, (sets) => {
    const moved = moveSetOrder(sets, setId, step);
    sets.length = 0;
    sets.push(...moved);
  });
  if (!result.ok) reportToolChestWriteFailure(result.reason);
}

/**
 * Explicit deep copy between homes (or a same-home import). The caller has
 * already resolved any conflict choice; the original is never touched.
 */
export function copySetToHome(options: {
  fromHome: ToolChestSource;
  setId: string;
  toHome: ToolChestSource;
  choice?: CopyConflictChoice;
  exportedAt?: string;
}): ToolSet | null {
  const source = findToolSet(setsForHome(options.fromHome), options.setId);
  if (!source) return null;
  const resources = resourcesForSetInHome(
    options.fromHome,
    source,
    store.project,
    getLocalLibraryResources(),
  );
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
      const result = withHomeSets(
        options.toHome,
        (sets) => upsertToolSet(sets, plan.set),
        resources,
      );
      if (!result.ok) {
        reportToolChestWriteFailure(result.reason);
        return null;
      }
      return plan.set;
    }
    plan.set.name = resolveConflictName(plan.set.name, targets, "copy");
  }
  const result = withHomeSets(options.toHome, (sets) => upsertToolSet(sets, plan.set), resources);
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return null;
  }
  return plan.set;
}

/** Repaints the rail button state after controller changes the host owns. */
export function refreshToolChestRailButton(): void {
  const btn = document.querySelector<HTMLButtonElement>("[data-toolchest-btn]");
  if (!btn) return;
  const open = isToolChestPanelOpen();
  btn.classList.toggle("is-active", open);
  btn.setAttribute("aria-pressed", String(open));
}

onLocalLibraryError((reason) => {
  reportToolChestWriteFailure(reason);
});
