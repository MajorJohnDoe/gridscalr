import { t } from "../../../i18n";
import { cloneScheduleViewState, type ScheduleViewState } from "../../../model/scheduleView";
import type { Project, ScheduleDefinition } from "../../../model/types";
import { clear, el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { resolveScheduleView, scheduleFieldInfo, type ResolvedScheduleView } from "../../schedules";
import { renderedScheduleColumnIds } from "./schedulesColumns";

/** Session-only toolbar chrome for Mängdscheman. */

export function scheduleSourceLabel(source: ScheduleDefinition["source"]): string {
  return t(
    source === "spaces"
      ? "schedules.builder.source.spaces"
      : "schedules.builder.source.measurements",
  );
}

export function scheduleMeta(
  project: Project,
  schedule: ScheduleDefinition,
  rowCount: number,
  groupBy: string | null,
): string {
  const rows = t("takeoffWorkspace.schedules.rows", { count: rowCount });
  if (!groupBy) {
    return t("takeoffWorkspace.schedules.meta", { rows, group: t("schedules.builder.noGrouping") });
  }
  const info = scheduleFieldInfo(project, schedule.source, groupBy);
  const field = info.invalid ? t("schedules.invalidField", { field: groupBy }) : info.label;
  return t("takeoffWorkspace.schedules.meta", {
    rows,
    group: t("schedules.builder.summaryGrouped", { field }),
  });
}

export function filteredEmptyState(onReset: () => void): HTMLElement {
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

export interface SchedulesToolbarCallbacks {
  onViewChange: (view: ScheduleViewState) => void;
  onReset: () => void;
}

export interface SchedulesToolbarRenderState {
  project: Project;
  schedule: ScheduleDefinition;
  view: ScheduleViewState;
}

export interface SchedulesToolbar {
  element: HTMLElement;
  render: (state: SchedulesToolbarRenderState) => void;
  dispose: () => void;
}

export function createSchedulesToolbar(callbacks: SchedulesToolbarCallbacks): SchedulesToolbar {
  let currentView: ScheduleViewState = cloneScheduleViewState(undefined);
  let currentSchedule: ScheduleDefinition | null = null;
  let currentResolved: ResolvedScheduleView | null = null;
  let filtersSignature = "";
  let groupSignature = "";
  let columnsSignature = "";

  const element = el("div", "sched-toolbar tws-sched-toolbar");
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", t("takeoffWorkspace.schedules.toolbarAria"));
  const filtersHost = el("div", "sched-toolbar-filters tws-sched-filters");
  const searchWrap = el("div", "d-search sched-search tws-sched-row-search");
  const searchIcon = el("span", "sched-search-icon");
  searchIcon.innerHTML = icon("search", 14);
  const searchInput = el("input", "d-input") as HTMLInputElement;
  searchInput.type = "search";
  searchInput.id = "tws-sched-row-search";
  searchInput.placeholder = t("takeoffWorkspace.schedules.searchRows");
  searchInput.setAttribute("aria-label", t("takeoffWorkspace.schedules.searchRowsAria"));
  searchInput.autocomplete = "off";
  searchWrap.append(searchIcon, searchInput);
  const groupSelect = el("select", "d-select tws-sched-group") as HTMLSelectElement;
  groupSelect.setAttribute("aria-label", t("schedules.builder.groupBy"));
  const spacer = el("span", "sched-toolbar-spacer");
  const colsWrap = el("div", "sched-cols-wrap tws-sched-cols-wrap");
  const colsButton = el("button", "d-btn is-small tws-sched-columns") as HTMLButtonElement;
  colsButton.type = "button";
  colsButton.innerHTML = icon("grid", 13);
  colsButton.append(el("span", "", t("takeoffWorkspace.schedules.columns")));
  colsButton.setAttribute("aria-haspopup", "true");
  colsButton.setAttribute("aria-expanded", "false");
  const colsPop = el("div", "d-pop sched-cols-pop tws-sched-cols-pop");
  colsPop.hidden = true;
  colsPop.setAttribute("role", "group");
  colsPop.setAttribute("aria-label", t("takeoffWorkspace.schedules.columnsTitle"));
  const colsList = el("div", "sched-cols-list");
  const colsNote = el("p", "sched-cols-note tws-sched-cols-note");
  colsNote.id = "tws-sched-cols-note";
  colsNote.setAttribute("role", "status");
  colsNote.hidden = true;
  colsPop.append(
    el("div", "pop-title", t("takeoffWorkspace.schedules.columnsTitle")),
    colsList,
    colsNote,
  );
  colsWrap.append(colsButton, colsPop);
  const resetButton = el("button", "d-btn is-small is-ghost tws-sched-reset") as HTMLButtonElement;
  resetButton.type = "button";
  resetButton.innerHTML = icon("close", 12);
  resetButton.append(el("span", "", t("schedules.filter.clear")));
  resetButton.title = t("schedules.filter.clear");
  resetButton.addEventListener("click", () => callbacks.onReset());
  element.append(filtersHost, groupSelect, searchWrap, spacer, colsWrap, resetButton);

  const filterSelects = new Map<string, HTMLSelectElement>();
  const columnCheckboxes = new Map<string, HTMLInputElement>();

  const update = (mutate: (next: ScheduleViewState) => void): void => {
    const next = cloneScheduleViewState(currentView);
    mutate(next);
    callbacks.onViewChange(next);
  };

  const closeColumns = (restoreFocus = false): void => {
    if (colsPop.hidden) return;
    colsPop.hidden = true;
    colsButton.setAttribute("aria-expanded", "false");
    colsNote.hidden = true;
    if (restoreFocus) colsButton.focus({ preventScroll: true });
  };
  const onOutside = (event: PointerEvent): void => {
    if (!colsPop.hidden && !colsWrap.contains(event.target as Node)) closeColumns();
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && !colsPop.hidden) {
      event.preventDefault();
      closeColumns(true);
    }
  };
  document.addEventListener("pointerdown", onOutside, true);
  document.addEventListener("keydown", onKey);
  colsButton.addEventListener("click", () => {
    const open = colsPop.hidden;
    colsPop.hidden = !open;
    colsButton.setAttribute("aria-expanded", String(open));
    if (open) colsNote.hidden = true;
  });
  searchInput.addEventListener("input", () => {
    update((next) => {
      next.search = searchInput.value;
    });
  });
  groupSelect.addEventListener("change", () => {
    const value = groupSelect.value;
    const saved = currentSchedule?.groupBy ?? "";
    update((next) => {
      if (value === saved) delete next.groupBy;
      else if (!value) next.groupBy = null;
      else next.groupBy = value;
    });
  });

  const rebuildFilters = (resolved: ResolvedScheduleView): void => {
    clear(filtersHost);
    filterSelects.clear();
    filtersHost.hidden = !resolved.filters.length;
    for (const control of resolved.filters) {
      const select = el("select", "d-select tws-sched-filter") as HTMLSelectElement;
      select.dataset.filterKey = control.key;
      select.setAttribute(
        "aria-label",
        t("takeoffWorkspace.schedules.filterAria", { filter: control.label }),
      );
      select.append(
        option("", t("takeoffWorkspace.schedules.filterAll", { filter: control.label }), true),
      );
      for (const entry of control.options) select.append(option(entry.value, entry.label));
      select.value = resolved.filterValues[control.key] ?? "";
      select.addEventListener("change", () => {
        const value = select.value;
        const key = control.key;
        update((next) => {
          if (value) next.filters[key] = value;
          else delete next.filters[key];
        });
      });
      filtersHost.append(select);
      filterSelects.set(control.key, select);
    }
  };

  const rebuildGroups = (resolved: ResolvedScheduleView): void => {
    clear(groupSelect);
    groupSelect.append(option("", t("schedules.builder.noGrouping"), !resolved.groupByValue));
    for (const entry of resolved.groupOptions) {
      groupSelect.append(option(entry.value, entry.label, entry.value === resolved.groupByValue));
    }
    groupSelect.value = resolved.groupByValue;
  };

  const toggleColumn = (columnId: string, checkbox: HTMLInputElement): void => {
    const resolved = currentResolved;
    if (!resolved) return;
    const hidden = new Set(resolved.hiddenColumnIds);
    if (checkbox.checked) hidden.delete(columnId);
    else hidden.add(columnId);
    const nextHidden = [...hidden];
    if (!checkbox.checked && renderedScheduleColumnIds(resolved, nextHidden).length === 0) {
      checkbox.checked = true;
      colsNote.textContent = t("takeoffWorkspace.schedules.columnsKeepOne");
      colsNote.hidden = false;
      return;
    }
    colsNote.hidden = true;
    update((next) => {
      next.hiddenColumnIds = nextHidden;
    });
  };

  const rebuildColumns = (resolved: ResolvedScheduleView): void => {
    clear(colsList);
    columnCheckboxes.clear();
    for (const column of resolved.columns) {
      const label = el("label", "check-row sched-col-option");
      const checkbox = el("input") as HTMLInputElement;
      checkbox.type = "checkbox";
      checkbox.dataset.columnId = column.id;
      checkbox.setAttribute("aria-describedby", colsNote.id);
      checkbox.checked = !resolved.hiddenColumnIds.includes(column.id);
      checkbox.addEventListener("change", () => toggleColumn(column.id, checkbox));
      label.append(checkbox, el("span", "", column.label));
      colsList.append(label);
      columnCheckboxes.set(column.id, checkbox);
    }
  };

  const render = (state: SchedulesToolbarRenderState): void => {
    currentSchedule = state.schedule;
    currentView = cloneScheduleViewState(state.view);
    const resolved = resolveScheduleView(state.project, state.schedule, state.view);
    currentResolved = resolved;
    const nextFiltersSig = JSON.stringify(resolved.filters);
    if (nextFiltersSig !== filtersSignature) {
      filtersSignature = nextFiltersSig;
      rebuildFilters(resolved);
    } else {
      for (const [key, select] of filterSelects) {
        select.value = resolved.filterValues[key as keyof typeof resolved.filterValues] ?? "";
      }
    }
    const nextGroupSig = JSON.stringify(resolved.groupOptions);
    if (nextGroupSig !== groupSignature) {
      groupSignature = nextGroupSig;
      rebuildGroups(resolved);
    } else {
      groupSelect.value = resolved.groupByValue;
    }
    if (resolved.search !== searchInput.value) searchInput.value = resolved.search;
    const nextColumnsSig = JSON.stringify(resolved.columns);
    if (nextColumnsSig !== columnsSignature) {
      columnsSignature = nextColumnsSig;
      rebuildColumns(resolved);
    } else {
      for (const [id, checkbox] of columnCheckboxes) {
        checkbox.checked = !resolved.hiddenColumnIds.includes(id);
      }
    }
    if (renderedScheduleColumnIds(resolved).length <= 1)
      colsNote.textContent = t("takeoffWorkspace.schedules.columnsKeepOne");
  };

  return {
    element,
    render,
    dispose: () => {
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("keydown", onKey);
      filterSelects.clear();
      columnCheckboxes.clear();
      clear(element);
    },
  };
}
