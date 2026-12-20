import type { ToolSet } from "../../../../model/types";
import type {
  ManagerSort,
  ManagerState,
  ManagerTab,
  ManagerTypeFilter,
  ManagerView,
} from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";

/** The controller surface the manager panes use; implemented by `screen.ts`. */
export interface ManagerContext {
  state: ManagerState;
  root: HTMLElement;
  currentSet(): { home: ToolChestSource; set: ToolSet } | null;
  setsFor(home: ToolChestSource): ToolSet[];
  refresh(): void;
  refreshMainContent(): void;
  refreshSelectionViews(): void;
  refreshSidebar(): void;
  refreshInspector(): void;
  selectSet(home: ToolChestSource, setId: string): void;
  selectGroup(setId: string, filter: string, home?: ToolChestSource): void;
  setTab(tab: ManagerTab): void;
  toggleSetExpanded(setId: string, expanded?: boolean): void;
  toggleGroupCollapsed(groupId: string): void;
  collapseAllGroups(collapsed: boolean): void;
  clearToolSelection(): void;
  activateTool(toolId: string, options?: { toggle?: boolean; range?: boolean }): void;
  selectAllVisible(checked: boolean): void;
  setSearch(query: string): void;
  setTypeFilter(value: ManagerTypeFilter): void;
  setFavouritesOnly(value: boolean): void;
  setView(view: ManagerView): void;
  setSort(sort: ManagerSort): void;
  setImportHome(home: ToolChestSource): void;
  clearToolFilters(): void;
  isReadOnly(home: ToolChestSource): boolean;
}
