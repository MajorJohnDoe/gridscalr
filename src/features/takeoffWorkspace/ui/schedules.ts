import { createScheduleViewState, type ScheduleViewState } from "../../../model/scheduleView";
import type { PageId, PageSize, Project, ScheduleDefinition } from "../../../model/types";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import {
  cachedSchedule,
  findSchedule,
  navigateScheduleRow,
  panelTable,
  resolveScheduleView,
  scheduleDisplayEntries,
  scheduleEmptyState,
  settlePanelTable,
  type ResolvedScheduleView,
  type ScheduleResult,
} from "../../schedules";
import { createSchedulesActions } from "./schedulesActions";
import {
  createSchedulesToolbar,
  filteredEmptyState,
  scheduleMeta,
  scheduleSourceLabel,
} from "./schedulesChrome";
import { renderSchedulesInspector } from "./schedulesInspector";
import { disposeSpaceLinkPicker } from "./spaceLinkPicker";
import { shouldOmitCategoryColumn } from "./schedulesColumns";
import { renderSchedulesPreview } from "./schedulesPreview";
import { createSchedulesRail } from "./schedulesRail";
import { takeoffWorkspaceProjectIdentity } from "../model/session";

/** Mängdscheman host: saved-schedule rail and selected live table. */
export const NO_SCHEDULE_REASON_ID = "tws-schedules-empty-hint";

export interface SchedulesViewHost {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  goToPage?: (page: number) => void;
  openProperties?: (pageId: PageId, layerId: string, itemId: string) => void;
  openSpace?: (spaceId: string) => void;
  pageSize?: (page: number) => PageSize | undefined;
  exportScheduleCsv?: (scheduleId: string) => void;
  importScheduleCsv?: (scheduleId: string) => void;
}

export interface SchedulesViewOptions extends SchedulesViewHost {
  reasonId: string;
  onSelectSchedule: (scheduleId: string) => void;
  onScheduleRailSearchChange?: (search: string) => void;
  onScheduleViewChange?: (scheduleId: string, view: ScheduleViewState) => void;
  onScheduleViewReset?: (scheduleId: string) => void;
  onScheduleGroupToggle?: (scheduleId: string, groupKey: string) => void;
  onScheduleRowSelect?: (scheduleId: string, rowId: string) => void;
  onRowSpaceLink?: (scheduleId: string, rowId: string, targetSpaceId: string | null) => void;
  onRefresh: () => void;
}

export interface SchedulesRenderState {
  selectedScheduleId: string | null;
  selectedRowId?: string | null;
  readOnly: boolean;
  scheduleRailSearch?: string;
  scheduleViews?: Readonly<Record<string, ScheduleViewState>>;
  collapsedGroups?: Readonly<Record<string, readonly string[]>>;
}

export interface SchedulesView {
  panel: HTMLElement;
  headActions: HTMLElement;
  render: (state: SchedulesRenderState) => void;
  dispose: () => void;
}

export function createSchedulesView(options: SchedulesViewOptions): SchedulesView {
  let selectedId: string | null = null;
  let disposed = false;

  const panel = el("section", "tws-view tws-view-schedules") as HTMLElement;
  panel.id = "tws-view-schedules";
  panel.dataset.twsView = "schedules";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "tws-tab-schedules");
  panel.tabIndex = 0;
  panel.hidden = true;
  const viewLabel = t("takeoffWorkspace.tab.schedules");

  const rail = createSchedulesRail({
    reasonId: options.reasonId,
    onSelectSchedule: options.onSelectSchedule,
    onScheduleRailSearchChange: options.onScheduleRailSearchChange,
    onRefresh: options.onRefresh,
  });
  let renderedProjectIdentity: string | null = null;

  const center = el("div", "tws-center tws-sched-center");
  center.dataset.twsMount = "schedules-center";
  const viewbar = el("div", "tws-viewbar tws-sched-viewbar");
  const title = el("h2", "tws-viewbar-title tws-sched-title", viewLabel);
  title.id = "tws-heading-schedules";
  title.dataset.twsViewHeading = "schedules";
  title.tabIndex = -1;
  const sourcePill = el("span", "d-pill tws-sched-source");
  sourcePill.hidden = true;
  const meta = el("span", "vb-meta tws-sched-meta");
  meta.hidden = true;
  viewbar.append(title, sourcePill, meta);
  const statusHost = el("div", "tws-sched-status");
  const tableRegion = el("div", "tws-schedules-region");
  const foot = el("div", "schedules-foot tws-sched-foot");

  const focusSelectedRail = (): void => rail.focusSelected(selectedId);

  const actions = createSchedulesActions({
    goToPage: options.goToPage,
    pageSize: options.pageSize,
    exportScheduleCsv: options.exportScheduleCsv,
    importScheduleCsv: options.importScheduleCsv,
    reasonId: options.reasonId,
    noScheduleReasonId: NO_SCHEDULE_REASON_ID,
    onSelectSchedule: options.onSelectSchedule,
    onRefresh: options.onRefresh,
    onFocusAfterDelete: focusSelectedRail,
  });
  const toolbar = createSchedulesToolbar({
    onViewChange: (view) => {
      if (selectedId) options.onScheduleViewChange?.(selectedId, view);
    },
    onReset: () => {
      if (selectedId) options.onScheduleViewReset?.(selectedId);
    },
  });
  toolbar.element.hidden = true;
  center.append(viewbar, toolbar.element, actions.confirm, statusHost, tableRegion, foot);

  const inspector = el("aside", "tws-inspector tws-sched-inspector");
  inspector.dataset.twsMount = "schedules-inspector";
  inspector.setAttribute("aria-label", t("takeoffWorkspace.inspectorAria", { view: viewLabel }));
  panel.append(rail.element, center, inspector);

  let inspectorProject: Project | null = null;
  let inspectorSchedule: ScheduleDefinition | null = null;
  let inspectorView: ResolvedScheduleView | null = null;
  let inspectorResult: ScheduleResult | null = null;
  let inspectorReadOnly = false;
  const renderInspectorFor = (rowId: string | null): void => {
    renderSchedulesInspector(inspector, {
      project: inspectorProject,
      schedule: inspectorSchedule,
      view: inspectorView,
      result: inspectorResult,
      rowId,
      readOnly: inspectorReadOnly,
      reasonId: options.reasonId,
      onReveal: (target) => {
        if (target.kind === "item") {
          options.navigateToItem?.(target.pageId, target.layerId, target.itemId);
        } else {
          options.goToPage?.(target.page);
        }
      },
      onOpenProperties: (target) =>
        options.openProperties?.(target.pageId, target.layerId, target.itemId),
      onOpenSpace: (target) => options.openSpace?.(target.spaceId),
      onRowSpaceLink: options.onRowSpaceLink
        ? (targetRowId, targetSpaceId) => {
            if (inspectorSchedule) {
              options.onRowSpaceLink?.(inspectorSchedule.id, targetRowId, targetSpaceId);
            }
          }
        : undefined,
    });
  };

  const renderCenter = (
    project: Project,
    schedule: ScheduleDefinition | undefined,
    readOnly: boolean,
    views: Readonly<Record<string, ScheduleViewState>>,
    collapsedGroups: Readonly<Record<string, readonly string[]>>,
    selectedRowId: string | null,
  ): void => {
    const projectIdentity = takeoffWorkspaceProjectIdentity(project);
    const sameProject = renderedProjectIdentity === projectIdentity;
    renderedProjectIdentity = projectIdentity;
    const active = document.activeElement;
    const tableHadFocus =
      sameProject && active instanceof HTMLElement && tableRegion.contains(active);
    const focusedGroupKey = tableHadFocus
      ? (active.closest<HTMLElement>(".schedules-group-row")?.dataset.groupKey ?? null)
      : null;
    const focusedRowId = tableHadFocus
      ? (active.closest<HTMLElement>(".schedules-row")?.dataset.rowId ?? null)
      : null;
    const previousTable = sameProject
      ? tableRegion.querySelector<HTMLElement>(".schedules-table-wrap")
      : null;
    const previousScroll = previousTable?.scrollTop ?? 0;
    const previousScrollLeft = previousTable?.scrollLeft ?? 0;
    clear(statusHost);
    clear(tableRegion);
    clear(foot);
    inspectorProject = project;
    inspectorReadOnly = readOnly;
    if (!schedule) {
      inspectorSchedule = null;
      inspectorView = null;
      inspectorResult = null;
      renderInspectorFor(null);
      toolbar.element.hidden = true;
      title.textContent = viewLabel;
      sourcePill.hidden = true;
      sourcePill.textContent = "";
      meta.hidden = true;
      meta.textContent = "";
      tableRegion.append(
        renderSchedulesPreview(project, {
          reasonId: options.reasonId,
          noScheduleReasonId: NO_SCHEDULE_REASON_ID,
          readOnly,
          onSelectSchedule: options.onSelectSchedule,
          onRefresh: options.onRefresh,
          pageSize: options.pageSize,
        }),
      );
      return;
    }
    const view = views[schedule.id] ?? createScheduleViewState();
    const resolved = resolveScheduleView(project, schedule, view);
    toolbar.element.hidden = false;
    toolbar.render({ project, schedule, view });
    const label = scheduleSourceLabel(schedule.source);
    const result = cachedSchedule(store.revision, project, schedule, resolved.computeOptions);
    inspectorSchedule = schedule;
    inspectorView = resolved;
    inspectorResult = result;
    title.textContent = schedule.name;
    sourcePill.hidden = false;
    sourcePill.className = `d-pill tws-sched-source ${schedule.source === "spaces" ? "is-local" : "is-accent"}`;
    sourcePill.textContent = label;
    meta.hidden = false;
    meta.textContent = scheduleMeta(project, schedule, result.rowCount, resolved.effectiveGroupBy);
    if (result.totals.some((total) => total.mixedUnits)) {
      statusHost.append(
        el("p", "schedules-mixed-warning tws-sched-warning", t("schedules.mixedUnits")),
      );
    }
    const entries = scheduleDisplayEntries(result);
    let tableWrap: HTMLElement | null = null;
    if (!entries.length) {
      const filterOrSearchActive =
        Object.keys(resolved.computeOptions.extra ?? {}).length > 0 ||
        Object.keys(resolved.computeOptions.fieldFilters ?? {}).length > 0 ||
        Boolean(resolved.computeOptions.search?.trim());
      const filteredOutRows =
        filterOrSearchActive && cachedSchedule(store.revision, project, schedule).rowCount > 0;
      tableRegion.append(
        filteredOutRows
          ? filteredEmptyState(() => options.onScheduleViewReset?.(schedule.id))
          : scheduleEmptyState({}, { withCreate: false }),
      );
    } else {
      const collapsed = new Set(collapsedGroups[schedule.id] ?? []);
      const collapsible = result.rowMode !== "grouped";
      tableWrap = panelTable({
        columns: result.columns,
        entries,
        totals: result.totals,
        rows: result.rows,
        caption: schedule.name,
        omitCategoryColumn: shouldOmitCategoryColumn(resolved),
        collapsedGroups: collapsible ? (groupKey) => collapsed.has(groupKey) : undefined,
        onToggleGroup: collapsible
          ? (groupKey) => options.onScheduleGroupToggle?.(schedule.id, groupKey)
          : undefined,
        selectedRowId,
        onSelectRow: (row) => {
          options.onScheduleRowSelect?.(schedule.id, row.rowId);
          renderInspectorFor(row.rowId);
        },
        onActivateRow: (row) =>
          navigateScheduleRow(row, result.source, {
            navigateToItem: options.navigateToItem,
            goToPage: options.goToPage,
          }),
      });
      tableRegion.append(tableWrap);
    }
    foot.append(
      el("span", "schedules-foot-count", t("schedules.footer", { count: result.rowCount })),
      el("span", "schedules-foot-hint", t("schedules.hiddenExcluded")),
    );
    if (result.problems.some((problem) => problem.code !== "missingName")) {
      foot.append(el("span", "schedules-foot-warning", t("schedules.invalidWarning")));
    }
    if (tableWrap) {
      settlePanelTable(tableWrap, {
        scrollTop: previousScroll,
        scrollLeft: previousScrollLeft,
        focusedGroupKey,
        focusedRowId,
        fallbackRowId: selectedRowId,
      });
    }
    renderInspectorFor(selectedRowId);
  };

  const render = (state: SchedulesRenderState): void => {
    if (disposed) return;
    const project = store.project;
    if (!project) return;
    selectedId = state.selectedScheduleId;
    const schedule = findSchedule(project, selectedId);
    rail.render(project, {
      selectedId,
      readOnly: state.readOnly,
      search: state.scheduleRailSearch ?? "",
    });
    actions.sync({ schedule, readOnly: state.readOnly });
    renderCenter(
      project,
      schedule,
      state.readOnly,
      state.scheduleViews ?? {},
      state.collapsedGroups ?? {},
      state.selectedRowId ?? null,
    );
  };

  return {
    panel,
    headActions: actions.element,
    render,
    dispose: () => {
      disposed = true;
      disposeSpaceLinkPicker(inspector);
      rail.dispose();
      toolbar.dispose();
      actions.sync({ schedule: undefined, readOnly: false });
      clear(panel);
    },
  };
}
