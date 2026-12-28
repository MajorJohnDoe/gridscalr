import { pageNumber } from "../../../model/pages";
import { spaceMeasurements } from "../../spaces";
import type { PageId, PageSize } from "../../../model/types";
import { store } from "../../../state/store";
import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { t, type MessageKey } from "../../../i18n";
import { cachedSchedule, findSchedule, scheduleDisplayEntries } from "../model";
import type {
  ScheduleColumnView,
  ScheduleDisplayEntry,
  ScheduleResult,
  ScheduleRow,
} from "../model";
import { cachedSummary, type SummaryTable } from "../summary";
import { summaryCardsElement } from "./panelCards";
import { emptyState } from "./panelNotice";
import {
  setSummarySelectedScheduleId,
  summarySelectedScheduleId,
  syncSummaryProject,
} from "./state";
import {
  scheduleCaption,
  scheduleGroupRowElement,
  scheduleHead,
  scheduleRowElement,
} from "./tableParts";

/**
 * The right-dock Takeoff tab: a compact, read-only live preview of the
 * project's takeoff. It shows the KPI cards, a saved-table selector and a few
 * read-only rows; editing, placement, export/import and creation live in the
 * full takeoff workspace. Nothing here writes the project.
 */

/** Rows (display entries) shown in the compact dock preview. */
export const DOCK_PREVIEW_ROW_LIMIT = 6;

export interface SummaryPanelHost {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  goToPage?: (page: number) => void;
  openSpaces?: () => void;
  /** Legacy settings alias: opens the workspace Definitioner Objects or Cards section. */
  openTakeoffSettings?: (tab: "objects" | "cards", focusId?: string) => void | Promise<void>;
  /** Opens the unified takeoff workspace dialog ("Mängd"). */
  openTakeoffDialog?: () => void | Promise<void>;
  /** Page size for the default placement box; missing falls back to A3. */
  pageSize?: (page: number) => PageSize | undefined;
  /** Repaints the shell after a panel-level change. */
  refresh?: () => void;
  /** Exports the selected schedule as CSV. */
  exportScheduleCsv?: (scheduleId: string) => void;
  /** Opens the CSV import flow for the selected schedule. */
  importScheduleCsv?: (scheduleId: string) => void;
}

export interface ScheduleRowNavigationHost {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  goToPage?: (page: number) => void;
}

export function navigateScheduleRow(
  row: ScheduleRow,
  source: ScheduleResult["source"],
  host: ScheduleRowNavigationHost,
): void {
  const project = store.project;
  if (!project) return;
  if (source === "measurements") {
    if (row.pageId && row.layerId) host.navigateToItem?.(row.pageId, row.layerId, row.entityId);
    return;
  }
  const link = (spaceMeasurements(project).get(row.entityId) ?? []).find((entry) => entry.visible);
  if (link) host.navigateToItem?.(link.pageId, link.layerId, link.itemId);
  else if (row.pageId) host.goToPage?.(pageNumber(project, row.pageId));
}

function reschedule(host: SummaryPanelHost): void {
  host.refresh?.();
}

function dockHeader(host: SummaryPanelHost): HTMLElement {
  const header = el("div", "schedules-dock-header");
  const title = el("h2", "schedules-dock-title", t("schedules.title"));
  const spacer = el("span", "schedules-dock-spacer");
  const settings = el("button", "btn btn-small schedules-dock-settings") as HTMLButtonElement;
  settings.type = "button";
  settings.title = t("schedules.dock.settings");
  settings.setAttribute("aria-label", t("schedules.dock.settings"));
  settings.dataset.summaryFocus = "dock-settings";
  settings.innerHTML = icon("settings", 14);
  settings.addEventListener("click", () => {
    void Promise.resolve(host.openTakeoffSettings?.("objects")).then(() => reschedule(host));
  });

  const open = el(
    "button",
    "btn btn-small btn-primary schedules-takeoff-workspace",
  ) as HTMLButtonElement;
  open.type = "button";
  open.title = t("schedules.dock.openTitle");
  open.dataset.summaryFocus = "takeoff-dialog";
  const openIcon = el("span", "schedules-dock-open-icon");
  openIcon.innerHTML = icon("external", 12);
  open.append(openIcon, el("span", "", t("schedules.dock.open")));
  open.addEventListener("click", () => {
    void Promise.resolve(host.openTakeoffDialog?.()).then(() => reschedule(host));
  });

  header.append(title, spacer, settings, open);
  return header;
}

function dockWrap(caption: string, table: HTMLElement, previousScroll: number): HTMLElement {
  const wrap = el("div", "schedules-table-wrap schedules-dock-table-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", caption);
  wrap.append(table);
  if (previousScroll) wrap.scrollTop = previousScroll;
  return wrap;
}

function builtInTable(
  summaryTable: SummaryTable,
  previousScroll: number,
): { element: HTMLElement; shown: number; total: number } {
  const total = summaryTable.rows.length;
  const rows = summaryTable.rows.slice(0, DOCK_PREVIEW_ROW_LIMIT);
  const table = el("table", "schedules-table schedules-dock-table schedules-built-in");
  table.append(el("caption", "schedules-visually-hidden", t("schedules.builtInCaption")));
  const head = el("thead");
  const headRow = el("tr");
  for (const key of ["group", "count", "length", "area", "unit"] as const) {
    const th = el("th", key === "group" || key === "unit" ? "" : "is-numeric");
    th.scope = "col";
    th.textContent = t(`schedules.table.${key}` as MessageKey);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el("tbody");
  for (const row of rows) {
    const tr = el("tr", "schedules-row");
    tr.append(
      el("td", "schedules-first-cell", row.label),
      el("td", "is-numeric", String(row.count)),
      el("td", "is-numeric", row.lengthText),
      el("td", "is-numeric", row.areaText),
      el("td", "", row.unit),
    );
    body.append(tr);
  }
  table.append(head, body);
  return {
    element: dockWrap(t("schedules.builtInCaption"), table, previousScroll),
    shown: rows.length,
    total,
  };
}

function dockTable(
  result: ScheduleResult,
  entries: readonly ScheduleDisplayEntry[],
  schedule: NonNullable<ReturnType<typeof findSchedule>>,
  previousScroll: number,
): HTMLElement {
  const allColumns = result.columns;
  const visibleIndexes = allColumns
    .map((_column, index) => index)
    .filter(
      (index) => !(schedule.groupBy === "category" && allColumns[index].field === "category"),
    );
  const columns: ScheduleColumnView[] = visibleIndexes.map((index) => allColumns[index]);
  const displayRow = (row: ScheduleRow): ScheduleRow =>
    visibleIndexes.length === allColumns.length
      ? row
      : { ...row, cells: visibleIndexes.map((index) => row.cells[index]) };
  const table = el("table", "schedules-table schedules-dock-table");
  table.append(scheduleCaption(schedule.name));
  const thead = el("thead");
  thead.append(scheduleHead(columns));
  const tbody = el("tbody");
  const columnCount = Math.max(1, columns.length);
  for (const entry of entries) {
    if (entry.type === "group") {
      tbody.append(scheduleGroupRowElement(entry.group, columnCount, { expandSubtotals: true }));
    } else {
      tbody.append(scheduleRowElement(displayRow(entry.row), columns));
    }
  }
  table.append(thead, tbody);
  return dockWrap(schedule.name, table, previousScroll);
}

function scheduleSelector(
  schedules: readonly NonNullable<ReturnType<typeof findSchedule>>[],
  selectedId: string | null,
  host: SummaryPanelHost,
): HTMLSelectElement {
  const select = el("select", "select schedules-schedule-select") as HTMLSelectElement;
  select.setAttribute("aria-label", t("schedules.pickerAria"));
  select.dataset.summaryFocus = "picker";
  if (!schedules.length) {
    select.append(option("", t("schedules.dock.noSchedules"), true));
    select.value = "";
    select.disabled = true;
    return select;
  }
  for (const entry of schedules) {
    select.append(option(entry.id, entry.name, entry.id === selectedId));
  }
  select.value = selectedId ?? "";
  select.addEventListener("change", () => {
    if (!select.value) return;
    setSummarySelectedScheduleId(select.value);
    reschedule(host);
  });
  return select;
}

export function renderSummaryPanel(host: SummaryPanelHost, previousScroll = 0): HTMLElement {
  const project = store.project;
  if (!project) {
    return el("div", "empty-note", t("schedules.noProject"));
  }
  syncSummaryProject(project.id);
  let selectedId = summarySelectedScheduleId();
  let schedule = selectedId ? findSchedule(project, selectedId) : undefined;
  if (selectedId && !schedule) {
    setSummarySelectedScheduleId(null);
    selectedId = null;
  }
  // The dock preview defaults to the first saved table when nothing valid is
  // selected; the selection is session state and never touches the project.
  if (!schedule && project.schedules.length) {
    schedule = project.schedules[0];
    setSummarySelectedScheduleId(schedule.id);
    selectedId = schedule.id;
  }

  const summary = cachedSummary(store.revision, project);
  const root = el("div", "schedules-panel");
  root.append(dockHeader(host));
  root.append(
    summaryCardsElement(summary.cards, () => undefined, "schedules-card", undefined, {
      customCards: summary.customCards,
      hideConfigure: true,
    }),
  );

  const controls = el("div", "schedules-dock-controls");
  controls.append(scheduleSelector(project.schedules, selectedId, host));
  root.append(controls);

  if (!schedule) {
    const preview = builtInTable(summary.table, previousScroll);
    if (!preview.total) {
      root.append(emptyState(undefined, { withCreate: false }));
    } else {
      root.append(preview.element);
      if (preview.total > preview.shown) {
        root.append(
          el(
            "p",
            "schedules-dock-limit",
            t("schedules.dock.limited", { shown: preview.shown, total: preview.total }),
          ),
        );
      }
    }
    root.append(el("p", "schedules-dock-hint", t("schedules.dock.previewHint")));
    return root;
  }

  const result = cachedSchedule(store.revision, project, schedule);
  const allEntries = scheduleDisplayEntries(result);
  if (!allEntries.length) {
    root.append(emptyState(undefined, { withCreate: false }));
  } else {
    const shownEntries = allEntries.slice(0, DOCK_PREVIEW_ROW_LIMIT);
    root.append(dockTable(result, shownEntries, schedule, previousScroll));
    if (allEntries.length > shownEntries.length) {
      root.append(
        el(
          "p",
          "schedules-dock-limit",
          t("schedules.dock.limited", {
            shown: shownEntries.length,
            total: allEntries.length,
          }),
        ),
      );
    }
  }
  root.append(el("p", "schedules-dock-hint", t("schedules.dock.hint")));
  return root;
}
