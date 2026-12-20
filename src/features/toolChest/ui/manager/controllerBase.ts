import { store } from "../../../../state/store";
import {
  createManagerState,
  filtersFromState,
  normalizeGroupFilter,
  normalizeTypeFilter,
  selectAllVisible as selectVisibleSelection,
  updateToolSelection,
  visibleOrderedToolIds,
  type ManagerSort,
  type ManagerState,
  type ManagerTab,
  type ManagerTypeFilter,
  type ManagerView,
} from "../../model/manager";
import { UNGROUPED_GROUP_FILTER } from "../../model/groups";
import { orderedSets } from "../../model/set";
import type { ToolChestSource } from "../../model/sourceFilter";
import { getLocalToolSets, getProjectToolSets, selectToolChestSet } from "../../state";
import type { ManagerContext } from "./context";

/**
 * Manager state and context operations shared by the screen. Rendering and
 * focus/scroll preservation are implemented by the screen subclass; every
 * mutation here updates state and then asks the screen to repaint the right
 * pane through the abstract refresh hooks.
 */

export abstract class ManagerControllerBase implements ManagerContext {
  state: ManagerState = createManagerState();
  root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  abstract refresh(): void;
  abstract refreshMainContent(): void;
  abstract refreshSelectionViews(): void;
  abstract refreshSidebar(): void;
  abstract refreshInspector(): void;

  setsFor(home: ToolChestSource) {
    return orderedSets(home === "project" ? getProjectToolSets() : getLocalToolSets());
  }

  currentSet(): {
    home: ToolChestSource;
    set: ReturnType<typeof getProjectToolSets>[number];
  } | null {
    if (!this.state.selectedSetId) return null;
    const sets = this.setsFor(this.state.selectedHome);
    const set = sets.find((entry) => entry.id === this.state.selectedSetId);
    return set ? { home: this.state.selectedHome, set } : null;
  }

  isReadOnly(home: ToolChestSource): boolean {
    return home === "project" && (!store.project || store.readOnly);
  }

  protected totalSets(): number {
    return this.setsFor("project").length + this.setsFor("local").length;
  }

  protected ensureState(): void {
    const projectSets = this.setsFor("project");
    const localSets = this.setsFor("local");
    let current =
      this.state.selectedSetId === null
        ? null
        : (projectSets.find(
            (set) => set.id === this.state.selectedSetId && this.state.selectedHome === "project",
          ) ??
          localSets.find(
            (set) => set.id === this.state.selectedSetId && this.state.selectedHome === "local",
          ) ??
          null);
    if (!current) {
      const firstProject = projectSets[0];
      const firstLocal = localSets[0];
      if (firstProject) {
        this.state.selectedHome = "project";
        this.state.selectedSetId = firstProject.id;
        current = firstProject;
      } else if (firstLocal) {
        this.state.selectedHome = "local";
        this.state.selectedSetId = firstLocal.id;
        current = firstLocal;
      } else {
        this.state.selectedSetId = null;
        this.state.groupFilter = "all";
        this.state.selectedToolIds.clear();
        this.state.anchorToolId = null;
        this.state.leadToolId = null;
      }
    }
    if (!current) {
      this.state.selectedToolIds.clear();
      this.state.anchorToolId = null;
      this.state.leadToolId = null;
      return;
    }
    this.state.groupFilter = normalizeGroupFilter(current, this.state.groupFilter);
    this.state.typeFilter = normalizeTypeFilter(current, this.state.typeFilter);
    const ids = new Set(current.tools.map((tool) => tool.id));
    for (const id of [...this.state.selectedToolIds]) {
      if (!ids.has(id)) this.state.selectedToolIds.delete(id);
    }
    if (this.state.leadToolId && !this.state.selectedToolIds.has(this.state.leadToolId)) {
      this.state.leadToolId = this.state.selectedToolIds.values().next().value ?? null;
    }
    if (this.state.anchorToolId && !ids.has(this.state.anchorToolId)) {
      this.state.anchorToolId = null;
    }
    if (
      this.state.tab === "exchange" &&
      this.state.importHome === "project" &&
      this.isReadOnly("project")
    ) {
      this.state.importHome = "local";
    }
  }

  protected clearSelectionState(): void {
    this.state.selectedToolIds.clear();
    this.state.anchorToolId = null;
    this.state.leadToolId = null;
  }

  setTab(tab: ManagerTab): void {
    this.state.tab = tab;
    this.refresh();
  }

  selectSet(home: ToolChestSource, setId: string): void {
    this.state.selectedHome = home;
    this.state.selectedSetId = setId;
    this.state.groupFilter = "all";
    this.state.search = "";
    this.state.typeFilter = "all";
    this.state.favouritesOnly = false;
    this.state.collapsedGroups.clear();
    this.clearSelectionState();
    this.state.expandedSets.add(setId);
    selectToolChestSet({ kind: "set", source: home, setId });
    this.refresh();
  }

  selectGroup(setId: string, filter: string, home?: ToolChestSource): void {
    const resolvedHome: ToolChestSource =
      home ??
      (this.state.selectedSetId === setId
        ? this.state.selectedHome
        : this.setsFor("project").some((set) => set.id === setId)
          ? "project"
          : "local");
    if (this.state.selectedSetId !== setId || this.state.selectedHome !== resolvedHome) {
      this.state.selectedHome = resolvedHome;
      this.state.selectedSetId = setId;
      this.state.search = "";
      this.state.typeFilter = "all";
      this.state.favouritesOnly = false;
      this.state.collapsedGroups.clear();
    }
    this.clearSelectionState();
    this.state.groupFilter = filter === UNGROUPED_GROUP_FILTER ? UNGROUPED_GROUP_FILTER : filter;
    this.state.expandedSets.add(setId);
    selectToolChestSet({ kind: "set", source: resolvedHome, setId });
    this.refresh();
  }

  toggleSetExpanded(setId: string, expanded?: boolean): void {
    const next = expanded ?? !this.state.expandedSets.has(setId);
    if (next) this.state.expandedSets.add(setId);
    else this.state.expandedSets.delete(setId);
    this.refreshSidebar();
  }

  toggleGroupCollapsed(groupId: string): void {
    if (this.state.collapsedGroups.has(groupId)) this.state.collapsedGroups.delete(groupId);
    else this.state.collapsedGroups.add(groupId);
    this.refreshMainContent();
  }

  collapseAllGroups(collapsed: boolean): void {
    const current = this.currentSet();
    if (!current) return;
    for (const group of current.set.groups ?? []) {
      if (collapsed) this.state.collapsedGroups.add(group.id);
      else this.state.collapsedGroups.delete(group.id);
    }
    this.refreshMainContent();
  }

  clearToolSelection(): void {
    this.clearSelectionState();
    this.refreshSelectionViews();
  }

  activateTool(toolId: string, options: { toggle?: boolean; range?: boolean } = {}): void {
    const current = this.currentSet();
    if (!current) return;
    const visibleIds = visibleOrderedToolIds(current.set, filtersFromState(this.state));
    if (!visibleIds.includes(toolId)) return;
    const update = updateToolSelection(
      {
        selected: this.state.selectedToolIds,
        anchor: this.state.anchorToolId,
        lead: this.state.leadToolId,
      },
      visibleIds,
      toolId,
      options,
    );
    this.state.selectedToolIds = update.selected;
    this.state.anchorToolId = update.anchor;
    this.state.leadToolId = update.lead;
    this.refreshSelectionViews();
  }

  selectAllVisible(checked: boolean): void {
    const current = this.currentSet();
    if (!current) return;
    const visibleIds = visibleOrderedToolIds(current.set, filtersFromState(this.state));
    const next = selectVisibleSelection(visibleIds, checked);
    this.state.selectedToolIds = next.selected;
    this.state.anchorToolId = next.anchor;
    this.state.leadToolId = next.lead;
    this.refreshSelectionViews();
  }

  setSearch(query: string): void {
    this.state.search = query;
    this.refreshMainContent();
  }

  setTypeFilter(value: ManagerTypeFilter): void {
    this.state.typeFilter = value;
    this.refreshMainContent();
  }

  setFavouritesOnly(value: boolean): void {
    this.state.favouritesOnly = value;
    this.refreshMainContent();
  }

  setView(view: ManagerView): void {
    this.state.view = view;
    this.refreshMainContent();
  }

  setSort(sort: ManagerSort): void {
    this.state.sort = sort;
    this.refreshMainContent();
  }

  setImportHome(home: ToolChestSource): void {
    this.state.importHome = home === "project" ? "project" : "local";
    this.refresh();
  }

  clearToolFilters(): void {
    this.state.search = "";
    this.state.typeFilter = "all";
    this.state.favouritesOnly = false;
    this.state.groupFilter = "all";
    this.clearSelectionState();
    this.refresh();
  }
}
