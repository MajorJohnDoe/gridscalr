import type { ScheduleViewState } from "../../../model/scheduleView";
import type { PageId, PageSize, SelectionRef } from "../../../model/types";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { viewOnlyPanelNote } from "../../viewOnly";
import {
  TAKEOFF_WORKSPACE_VIEWS,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceTarget,
  type TakeoffWorkspaceTargetInput,
  type TakeoffWorkspaceView,
} from "../model/navigation";
import type { TakeoffScheduleSessionChange } from "../model/session";
import type { TakeoffFieldsFilter, TakeoffObjectsFilter } from "../model/sessionFields";
import { takeoffWorkspaceReadiness, type TakeoffReadinessAction } from "../model/readiness";
import { takeoffWorkspaceProjectSummary } from "../model/summary";
import { createDefinitionerView } from "./definitioner";
import { focusNode, focusWorkspaceTarget } from "./focus";
import { createHelpPopover } from "./help";
import { createOrderView } from "./order";
import { createReadinessStrip } from "./readiness";
import { createSchedulesView } from "./schedules";
import { createSpacesView } from "./spaces";
import { createTabs } from "./tabs";
import type {
  TakeoffOrderKpiTrace,
  TakeoffOrderObjectAction,
  TakeoffOrderSelectionState,
  TakeoffQuantityExportKind,
} from "../model/order";

/**
 * Full-window shell of the takeoff workspace. It owns the app-chrome view
 * layout (header, tabs, primary mount points and the Definitioner host); the
 * controller owns state and navigation, and the shared builders own edits.
 */

const VIEW_ONLY_REASON_ID = "tws-view-only-reason";

export interface WorkspaceShellCallbacks {
  onBack: () => void;
  onSelectView: (view: TakeoffWorkspaceView) => void;
  onSelectSection: (section: TakeoffDefinitionsSection) => void;
  onNavigate: (target: TakeoffWorkspaceTargetInput) => void;
  onRefreshDefinitions: () => void;
  onDefinitionsObjectsFilterChange: (filter: TakeoffObjectsFilter) => void;
  onDefinitionsFieldsFilterChange: (filter: TakeoffFieldsFilter) => void;
  onDefinitionsObjectSelectionChange: (id: string | null) => void;
  onDefinitionsFieldSelectionChange: (id: string | null) => void;
  onDefinitionsCardSelectionChange: (id: string | null) => void;
  onSelectSchedule: (scheduleId: string) => void;
  onScheduleSessionChange: (change: TakeoffScheduleSessionChange) => void;
  onRowSpaceLink?: (scheduleId: string, rowId: string, targetSpaceId: string | null) => void;
  onOrderSessionChange?: (selection: TakeoffOrderSelectionState) => void;
  onOrderRestoreExcluded?: (refs: readonly SelectionRef[]) => void;
  onOrderClearFilters?: () => void;
  onOrderEditObject?: (action: TakeoffOrderObjectAction) => void;
  onRefresh: () => void;
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  goToPage?: (page: number) => void;
  openProperties?: (pageId: PageId, layerId: string, itemId: string) => void;
  pageSize?: (page: number) => PageSize | undefined;
  exportScheduleCsv?: (scheduleId: string) => void;
  importScheduleCsv?: (scheduleId: string) => void;
  exportQuantity?: (kind: TakeoffQuantityExportKind) => void;
  onShowTakeoffExcluded?: () => void;
  onReadinessAction: (action: TakeoffReadinessAction) => void;
}

export interface WorkspaceRenderState {
  view: TakeoffWorkspaceView;
  section: TakeoffDefinitionsSection;
  readOnly: boolean;
  selectedScheduleId: string | null;
  selectedRowId: string | null;
  orderSelectedRowKey?: string | null;
  orderKpiTrace?: TakeoffOrderKpiTrace | null;
  scheduleRailSearch: string;
  scheduleViews: Readonly<Record<string, ScheduleViewState>>;
  collapsedGroups: Readonly<Record<string, readonly string[]>>;
  target?: TakeoffWorkspaceTarget | null;
  definitionsObjectsFilter: TakeoffObjectsFilter;
  definitionsFieldsFilter: TakeoffFieldsFilter;
  definitionsObjectSelection: string | null;
  definitionsFieldSelection: string | null;
  definitionsCardSelection: string | null;
  focus: "target" | "tab" | "none";
}

export interface WorkspaceShell {
  root: HTMLElement;
  render: (state: WorkspaceRenderState) => void;
  updateSummary: () => void;
  focusActiveTab: () => void;
  focusRoomTextAction: () => boolean;
  closeHelp: () => void;
  deactivate: () => void;
  dispose: () => void;
}
function buildHeader(callbacks: WorkspaceShellCallbacks): {
  head: HTMLElement;
  subtitle: HTMLElement;
  help: ReturnType<typeof createHelpPopover>;
  gear: HTMLButtonElement;
  headActions: HTMLElement;
} {
  const head = el("header", "tws-head");
  const back = el("button", "d-btn is-ghost is-small tws-back") as HTMLButtonElement;
  back.type = "button";
  back.title = t("takeoffWorkspace.backTitle");
  back.innerHTML = icon("chevronLeft", 14);
  back.append(el("span", "", t("takeoffWorkspace.back")));
  back.addEventListener("click", () => callbacks.onBack());

  const titleBlock = el("div", "tws-title-block");
  const titleTile = el("span", "tws-title-tile");
  titleTile.innerHTML = icon("schedule", 16);
  const titleText = el("div", "tws-title-text");
  const title = el("h1", "", t("takeoffWorkspace.title"));
  title.id = "tws-title";
  const subtitle = el("p", "tws-subtitle");
  titleText.append(title, subtitle);
  titleBlock.append(titleTile, titleText);

  const headActions = el("div", "tws-head-actions");
  headActions.dataset.twsHeadActions = "";
  const help = createHelpPopover(() =>
    callbacks.onNavigate({ view: "definitions", section: "objects" }),
  );
  const gear = el("button", "d-iconbtn tws-icon-btn tws-gear") as HTMLButtonElement;
  gear.type = "button";
  gear.innerHTML = icon("settings", 16);
  gear.title = t("takeoffWorkspace.openDefinitions");
  gear.setAttribute("aria-label", t("takeoffWorkspace.openDefinitions"));
  gear.setAttribute("aria-pressed", "false");
  gear.addEventListener("click", () =>
    callbacks.onNavigate({ view: "definitions", section: "objects" }),
  );
  head.append(back, titleBlock, headActions, help.button, gear, help.popover);
  return { head, subtitle, help, gear, headActions };
}
export function createWorkspaceShell(callbacks: WorkspaceShellCallbacks): WorkspaceShell {
  const root = el("main", "tws");
  root.setAttribute("aria-labelledby", "tws-title");
  const { head, subtitle, help, gear, headActions } = buildHeader(callbacks);
  const { tabs, buttons: tabButtons, counts: tabCounts } = createTabs(callbacks.onSelectView);
  const readiness = createReadinessStrip({
    onMissingSpace: () => callbacks.onReadinessAction("missing-space"),
    onMissingArea: () => callbacks.onReadinessAction("missing-area"),
    onRoomNames: () => callbacks.onReadinessAction("room-names"),
    onPageScale: () => callbacks.onReadinessAction("page-scale"),
  });

  const schedulesView = createSchedulesView({
    reasonId: VIEW_ONLY_REASON_ID,
    onSelectSchedule: (scheduleId) => callbacks.onSelectSchedule(scheduleId),
    onScheduleRailSearchChange: (search) =>
      callbacks.onScheduleSessionChange({ type: "railSearch", search }),
    onScheduleViewChange: (scheduleId, view) =>
      callbacks.onScheduleSessionChange({ type: "view", scheduleId, view }),
    onScheduleViewReset: (scheduleId) =>
      callbacks.onScheduleSessionChange({ type: "resetView", scheduleId }),
    onScheduleGroupToggle: (scheduleId, groupKey) =>
      callbacks.onScheduleSessionChange({ type: "toggleGroup", scheduleId, groupKey }),
    onScheduleRowSelect: (scheduleId, rowId) =>
      callbacks.onScheduleSessionChange({ type: "selectRow", scheduleId, rowId }),
    onRowSpaceLink: callbacks.onRowSpaceLink,
    onRefresh: () => callbacks.onRefresh(),
    navigateToItem: callbacks.navigateToItem,
    goToPage: callbacks.goToPage,
    openProperties: callbacks.openProperties,
    openSpace: (spaceId) => callbacks.onNavigate({ view: "spaces", focusId: spaceId }),
    pageSize: callbacks.pageSize,
    exportScheduleCsv: callbacks.exportScheduleCsv,
    importScheduleCsv: callbacks.importScheduleCsv,
  });
  const orderView = createOrderView({
    exportQuantity: callbacks.exportQuantity,
    onShowTakeoffExcluded: callbacks.onShowTakeoffExcluded,
    reasonId: VIEW_ONLY_REASON_ID,
    ...(callbacks.onOrderSessionChange
      ? { onSelectionChange: callbacks.onOrderSessionChange }
      : {}),
    ...(callbacks.onOrderRestoreExcluded
      ? { onRestoreExcluded: callbacks.onOrderRestoreExcluded }
      : {}),
    ...(callbacks.onOrderClearFilters ? { onClearFilters: callbacks.onOrderClearFilters } : {}),
    navigateToItem: callbacks.navigateToItem,
    openProperties: callbacks.openProperties,
    ...(callbacks.onOrderEditObject ? { onEditObject: callbacks.onOrderEditObject } : {}),
  });
  const spacesView = createSpacesView({
    reasonId: VIEW_ONLY_REASON_ID,
    navigateToItem: callbacks.navigateToItem,
    openProperties: callbacks.openProperties,
    onManageFields: () =>
      callbacks.onNavigate({
        view: "definitions",
        section: "fields",
        focusControl: "manageFields",
        pulse: true,
      }),
  });
  headActions.append(schedulesView.headActions, orderView.headActions);
  const viewOnlyHost = el("div", "tws-viewonly");
  viewOnlyHost.hidden = true;
  const viewOnlyNote = viewOnlyPanelNote();
  viewOnlyNote.id = VIEW_ONLY_REASON_ID;
  viewOnlyHost.append(viewOnlyNote);

  const body = el("div", "tws-body");
  const panels = new Map<TakeoffWorkspaceView, HTMLElement>();
  let definitionerView: ReturnType<typeof createDefinitionerView> | null = null;
  for (const view of TAKEOFF_WORKSPACE_VIEWS) {
    if (view === "schedules") {
      body.append(schedulesView.panel);
      panels.set(view, schedulesView.panel);
    } else if (view === "order") {
      body.append(orderView.panel);
      panels.set(view, orderView.panel);
    } else if (view === "spaces") {
      body.append(spacesView.panel);
      panels.set(view, spacesView.panel);
    } else if (view === "definitions") {
      const panel = el("section", "tws-view tws-view-definitions") as HTMLElement;
      panel.id = `tws-view-${view}`;
      panel.dataset.twsView = view;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", `tws-tab-${view}`);
      panel.tabIndex = 0;
      panel.hidden = true;
      definitionerView = createDefinitionerView({
        reasonId: VIEW_ONLY_REASON_ID,
        onSelectSection: (section) => callbacks.onSelectSection(section),
        onReturn: () => callbacks.onRefreshDefinitions(),
        onObjectsFilterChange: callbacks.onDefinitionsObjectsFilterChange,
        onFieldsFilterChange: callbacks.onDefinitionsFieldsFilterChange,
        onObjectSelectionChange: callbacks.onDefinitionsObjectSelectionChange,
        onFieldSelectionChange: callbacks.onDefinitionsFieldSelectionChange,
        onCardSelectionChange: callbacks.onDefinitionsCardSelectionChange,
        onNavigate: callbacks.onNavigate,
      });
      panel.append(definitionerView.rail, definitionerView.center, definitionerView.inspector);
      body.append(panel);
      panels.set(view, panel);
    }
  }

  root.append(head, tabs, viewOnlyHost, readiness.element, body);

  let activeView: TakeoffWorkspaceView | null = null;
  let pulseTimer: number | undefined;
  let pulseElement: HTMLElement | null = null;
  let disposed = false;
  const clearPulse = (): void => {
    if (pulseTimer !== undefined) {
      window.clearTimeout(pulseTimer);
      pulseTimer = undefined;
    }
    if (pulseElement) {
      pulseElement.classList.remove("defs-attention");
      pulseElement = null;
    }
  };
  const startPulse = (element: HTMLElement): void => {
    clearPulse();
    pulseElement = element;
    element.classList.add("defs-attention");
    pulseTimer = window.setTimeout(() => {
      if (!disposed && pulseElement === element) {
        element.classList.remove("defs-attention");
        pulseElement = null;
      }
      pulseTimer = undefined;
    }, 1600);
  };

  const updateSummary = (): void => {
    const project = store.project;
    const summary = takeoffWorkspaceProjectSummary(project);
    subtitle.textContent = summary
      ? t("takeoffWorkspace.subtitle", {
          name: summary.name,
          pages: summary.pages,
          objects: summary.objects,
        })
      : "";
    tabCounts.get("schedules")!.textContent = String(project?.schedules.length ?? 0);
    tabCounts.get("spaces")!.textContent = String(project?.spaces.length ?? 0);
    readiness.render(takeoffWorkspaceReadiness(project), activeView === "definitions");
    definitionerView?.updateMeta();
    if (activeView === "definitions") definitionerView?.syncLive();
  };

  const focusActiveTab = (): void => {
    const active = [...tabButtons.entries()].find(
      ([, button]) => button.getAttribute("aria-selected") === "true",
    )?.[1];
    active?.focus({ preventScroll: true });
  };

  const focusRoomTextAction = (): boolean => {
    const panel = panels.get("spaces");
    const button = panel?.querySelector<HTMLButtonElement>(".spaces-room-text") ?? null;
    if (!button || button.disabled) return false;
    const focused = focusNode(button);
    if (focused) startPulse(button);
    return focused;
  };
  const render = (state: WorkspaceRenderState): void => {
    if (disposed) return;
    activeView = state.view;
    viewOnlyNote.textContent = t("viewOnly.panelNote");
    viewOnlyHost.hidden = !state.readOnly;
    for (const view of TAKEOFF_WORKSPACE_VIEWS) {
      const active = view === state.view;
      const button = tabButtons.get(view)!;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      const panel = panels.get(view)!;
      panel.hidden = !active;
    }
    const definitionsActive = state.view === "definitions";
    const schedulesActive = state.view === "schedules";
    const orderActive = state.view === "order";
    const spacesActive = state.view === "spaces";
    gear.classList.toggle("is-active", definitionsActive);
    gear.setAttribute("aria-pressed", String(definitionsActive));
    headActions.hidden = !schedulesActive && !orderActive;
    schedulesView.headActions.hidden = !schedulesActive;
    orderView.headActions.hidden = !orderActive;
    if (schedulesActive) {
      schedulesView.render({
        selectedScheduleId: state.selectedScheduleId,
        selectedRowId: state.selectedRowId,
        readOnly: state.readOnly,
        scheduleRailSearch: state.scheduleRailSearch,
        scheduleViews: state.scheduleViews,
        collapsedGroups: state.collapsedGroups,
      });
    }
    orderView.render({
      active: orderActive,
      readOnly: state.readOnly,
      ...(state.orderSelectedRowKey !== undefined
        ? { selectedRowKey: state.orderSelectedRowKey }
        : {}),
      ...(state.orderKpiTrace !== undefined ? { kpiTrace: state.orderKpiTrace } : {}),
    });
    spacesView.render({
      active: spacesActive,
      target: spacesActive ? (state.target ?? null) : null,
    });
    if (definitionsActive) {
      definitionerView!.setSection(state.section, {
        target: state.target ?? null,
        readOnly: state.readOnly,
        objectsFilter: state.definitionsObjectsFilter,
        fieldsFilter: state.definitionsFieldsFilter,
        objectSelection: state.definitionsObjectSelection,
        fieldSelection: state.definitionsFieldSelection,
        cardSelection: state.definitionsCardSelection,
      });
    }
    updateSummary();
    clearPulse();
    if (state.focus === "tab") focusActiveTab();
    else if (state.focus === "target" && state.target) {
      focusWorkspaceTarget(state.target, {
        panelFor: (view) => panels.get(view) ?? null,
        definitionsSection: () => definitionerView?.currentSectionElement() ?? null,
        startPulse,
      });
    }
  };

  return {
    root,
    render,
    updateSummary,
    focusActiveTab,
    focusRoomTextAction,
    closeHelp: () => help.close(),
    deactivate: () => orderView.deactivate(),
    dispose: () => {
      disposed = true;
      clearPulse();
      help.dispose();
      readiness.dispose();
      schedulesView.dispose();
      orderView.dispose();
      spacesView.dispose();
      definitionerView?.dispose();
      clear(root);
    },
  };
}
