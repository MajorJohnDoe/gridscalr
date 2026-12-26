import { createScheduleViewState, type ScheduleViewState } from "../../../model/scheduleView";
import type { PageId, PageSize, Project, ScheduleDefinition } from "../../../model/types";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  cachedSchedule,
  findSchedule,
  navigateScheduleRow,
  openScheduleBuilder,
  panelTable,
  resolveScheduleView,
  scheduleDisplayEntries,
  scheduleEmptyState,
} from "../../schedules";
import { createSchedulesActions } from "./schedulesActions";
import { createSchedulesToolbar, scheduleMeta, scheduleSourceLabel } from "./schedulesChrome";
import { renderSchedulesPreview } from "./schedulesPreview";

/** Mängdscheman host: saved-schedule rail and selected live table. */
export const NO_SCHEDULE_REASON_ID = "tws-schedules-empty-hint";

export interface SchedulesViewHost {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  goToPage?: (page: number) => void;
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
  onRefresh: () => void;
}

export interface SchedulesRenderState {
  selectedScheduleId: string | null;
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

function filteredEmptyState(onReset: () => void): HTMLElement {
  const empty = el("div", "d-empty tws-sched-empty tws-sched-filtered-empty");
  const mark = el("span", "d-empty-icon");
  mark.innerHTML = icon("search", 18);
  const reset = el(
    "button",
    "d-btn is-primary is-small tws-sched-empty-reset",
    t("schedules.filter.clear"),
  ) as HTMLButtonElement;
  reset.type = "button";
  reset.addEventListener("click", onReset);
  empty.append(
    mark,
    el("h4", "", t("takeoffWorkspace.schedules.filteredEmptyTitle")),
    el("p", "", t("takeoffWorkspace.schedules.filteredEmptyHint")),
    reset,
  );
  return empty;
}

export function createSchedulesView(options: SchedulesViewOptions): SchedulesView {
  let selectedId: string | null = null;
  let disposed = false;
  let railSearch = "";
  const railButtons = new Map<string, HTMLButtonElement>();

  const panel = el("section", "tws-view tws-view-schedules") as HTMLElement;
  panel.id = "tws-view-schedules";
  panel.dataset.twsView = "schedules";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "tws-tab-schedules");
  panel.tabIndex = 0;
  panel.hidden = true;
  const viewLabel = t("takeoffWorkspace.tab.schedules");

  const rail = el("aside", "tws-rail tws-sched-rail");
  rail.dataset.twsMount = "schedules-rail";
  rail.setAttribute("aria-label", t("takeoffWorkspace.railAria", { view: viewLabel }));
  const pad = el("div", "rail-pad");
  const railSearchWrap = el("div", "d-search rail-search tws-sched-rail-search");
  const railSearchIcon = el("span", "rail-search-icon");
  railSearchIcon.innerHTML = icon("search", 14);
  const railSearchInput = el("input", "d-input") as HTMLInputElement;
  railSearchInput.type = "search";
  railSearchInput.id = "tws-sched-rail-search";
  railSearchInput.placeholder = t("takeoffWorkspace.schedules.railSearch");
  railSearchInput.setAttribute("aria-label", t("takeoffWorkspace.schedules.railSearchAria"));
  railSearchInput.autocomplete = "off";
  railSearchInput.addEventListener("input", () =>
    options.onScheduleRailSearchChange?.(railSearchInput.value),
  );
  railSearchWrap.append(railSearchIcon, railSearchInput);
  const titleRow = el("div", "rail-title-row");
  const count = el("span", "d-pill tws-sched-count", "0");
  const add = el(
    "button",
    "d-btn is-small is-primary rail-add-btn tws-sched-new",
  ) as HTMLButtonElement;
  add.type = "button";
  add.id = "tws-sched-new";
  add.dataset.twsAction = "new-schedule";
  add.textContent = t("takeoffWorkspace.schedules.new");
  add.title = t("takeoffWorkspace.schedules.newAria");
  add.setAttribute("aria-label", t("takeoffWorkspace.schedules.new"));
  add.addEventListener("click", () => {
    if (store.readOnly) return;
    void openScheduleBuilder().then(() => {
      options.onRefresh();
      if (add.isConnected && !add.disabled) add.focus({ preventScroll: true });
    });
  });
  titleRow.append(el("h2", "", viewLabel), count, add);
  const list = el("div", "sched-list tws-sched-list");
  const railEmpty = el(
    "p",
    "rail-note tws-sched-rail-empty",
    t("takeoffWorkspace.schedules.railEmpty"),
  );
  railEmpty.hidden = true;
  pad.append(
    railSearchWrap,
    titleRow,
    list,
    railEmpty,
    el("div", "rail-spacer"),
    el("p", "rail-note", t("takeoffWorkspace.schedules.railNote")),
  );
  rail.append(pad);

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

  const focusRailButton = (id: string): void => {
    const target = railButtons.get(id);
    if (!target || !target.isConnected || target.disabled) return;
    target.focus({ preventScroll: true });
  };
  const focusSelectedRail = (): void => {
    if (selectedId) focusRailButton(selectedId);
    if (document.activeElement === document.body && add.isConnected && !add.disabled) {
      add.focus({ preventScroll: true });
    }
  };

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
  panel.append(rail, center, inspector);

  const renderRail = (project: Project, readOnly: boolean, search: string): void => {
    const schedules = project.schedules;
    count.textContent = String(schedules.length);
    add.disabled = readOnly;
    if (readOnly) {
      add.title = t("viewOnly.disabled");
      add.setAttribute("aria-describedby", options.reasonId);
    } else {
      add.title = t("takeoffWorkspace.schedules.newAria");
      add.removeAttribute("aria-describedby");
    }
    const active = document.activeElement;
    const focusedId =
      active instanceof HTMLElement && list.contains(active)
        ? (active.dataset.scheduleId ?? null)
        : null;
    clear(list);
    railButtons.clear();
    const query = search.trim().toLocaleLowerCase();
    let visibleCount = 0;
    for (const entry of schedules) {
      const result = cachedSchedule(store.revision, project, entry);
      const label = scheduleSourceLabel(entry.source);
      const metaText = `${label} · ${t("takeoffWorkspace.schedules.rows", { count: result.rowCount })}`;
      if (
        query &&
        !entry.name.toLocaleLowerCase().includes(query) &&
        !label.toLocaleLowerCase().includes(query) &&
        !metaText.toLocaleLowerCase().includes(query)
      ) {
        continue;
      }
      visibleCount += 1;
      const isActive = entry.id === selectedId;
      const item = el(
        "button",
        `sched-item tws-sched-item${isActive ? " is-active" : ""}`,
      ) as HTMLButtonElement;
      item.type = "button";
      item.dataset.scheduleId = entry.id;
      item.dataset.twsTargetId = entry.id;
      item.setAttribute("aria-pressed", String(isActive));
      item.title = entry.name;
      const mark = el("span", "sched-icon");
      mark.innerHTML = icon(entry.source === "spaces" ? "shapes" : "schedule", 14);
      const main = el("span", "sched-main");
      main.append(el("span", "sched-name", entry.name), el("span", "sched-meta", metaText));
      const pill = el(
        "span",
        `d-pill tws-sched-pill ${entry.source === "spaces" ? "is-local" : "is-accent"}`,
        label,
      );
      item.append(mark, main, pill);
      item.addEventListener("click", () => {
        if (entry.id !== selectedId) options.onSelectSchedule(entry.id);
        focusRailButton(entry.id);
      });
      list.append(item);
      railButtons.set(entry.id, item);
    }
    railEmpty.textContent =
      schedules.length === 0
        ? t("takeoffWorkspace.schedules.railEmpty")
        : t("takeoffWorkspace.schedules.railSearchEmpty");
    railEmpty.hidden = schedules.length === 0 ? false : visibleCount > 0;
    if (focusedId) focusRailButton(focusedId);
  };

  const renderCenter = (
    project: Project,
    schedule: ScheduleDefinition | undefined,
    readOnly: boolean,
    views: Readonly<Record<string, ScheduleViewState>>,
    collapsedGroups: Readonly<Record<string, readonly string[]>>,
  ): void => {
    const active = document.activeElement;
    const focusedGroupKey =
      active instanceof HTMLElement && tableRegion.contains(active)
        ? (active.closest<HTMLElement>(".schedules-group-row")?.dataset.groupKey ?? null)
        : null;
    clear(statusHost);
    clear(tableRegion);
    clear(foot);
    if (!schedule) {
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
    if (!entries.length) {
      tableRegion.append(
        resolved.active
          ? filteredEmptyState(() => options.onScheduleViewReset?.(schedule.id))
          : scheduleEmptyState({}, { withCreate: false }),
      );
    } else {
      const collapsed = new Set(collapsedGroups[schedule.id] ?? []);
      tableRegion.append(
        panelTable({
          columns: result.columns,
          entries,
          totals: result.totals,
          rows: result.rows,
          caption: schedule.name,
          omitCategoryColumn: resolved.effectiveGroupBy === "category",
          collapsedGroups: (groupKey) => collapsed.has(groupKey),
          onToggleGroup: (groupKey) => options.onScheduleGroupToggle?.(schedule.id, groupKey),
          onNavigate: (row) =>
            navigateScheduleRow(row, result.source, {
              navigateToItem: options.navigateToItem,
              goToPage: options.goToPage,
            }),
        }),
      );
      if (focusedGroupKey) {
        const row = [...tableRegion.querySelectorAll<HTMLElement>(".schedules-group-row")].find(
          (candidate) => candidate.dataset.groupKey === focusedGroupKey,
        );
        row?.querySelector<HTMLButtonElement>(".schedules-group-toggle")?.focus();
      }
    }
    foot.append(
      el("span", "schedules-foot-count", t("schedules.footer", { count: result.rowCount })),
      el("span", "schedules-foot-hint", t("schedules.hiddenExcluded")),
    );
    if (result.problems.some((problem) => problem.code !== "missingName")) {
      foot.append(el("span", "schedules-foot-warning", t("schedules.invalidWarning")));
    }
  };

  const render = (state: SchedulesRenderState): void => {
    if (disposed) return;
    const project = store.project;
    if (!project) return;
    selectedId = state.selectedScheduleId;
    railSearch = state.scheduleRailSearch ?? "";
    if (railSearchInput.value !== railSearch) railSearchInput.value = railSearch;
    const schedule = findSchedule(project, selectedId);
    renderRail(project, state.readOnly, railSearch);
    actions.sync({ schedule, readOnly: state.readOnly });
    renderCenter(
      project,
      schedule,
      state.readOnly,
      state.scheduleViews ?? {},
      state.collapsedGroups ?? {},
    );
  };

  return {
    panel,
    headActions: actions.element,
    render,
    dispose: () => {
      disposed = true;
      railButtons.clear();
      toolbar.dispose();
      actions.sync({ schedule: undefined, readOnly: false });
      clear(panel);
    },
  };
}
