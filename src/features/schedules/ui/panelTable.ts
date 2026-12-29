import { el, clear } from "../../../ui/dom";
import { t } from "../../../i18n";
import type {
  ScheduleColumnView,
  ScheduleDisplayEntry,
  ScheduleRow,
  ScheduleTotalValue,
} from "../model";
import {
  scheduleCaption,
  scheduleEmptyRow,
  scheduleFootRow,
  scheduleGroupRowElement,
  scheduleHead,
  scheduleRowElement,
  scheduleTotalRow,
} from "./tableParts";
import { panelTotalRows } from "./panelTotals";

/**
 * The live takeoff table. It is virtualised: a 1 000-row takeoff table renders only
 * the rows inside the scroll window plus a small overscan, with spacer rows
 * preserving the scroll height. Must match the workspace table CSS tbody row
 * height (`takeoff-workspace-views.css`) so spacers and scroll offsets stay exact.
 */

export const SCHEDULE_ROW_HEIGHT = 41;
/** Workspace sticky `.schedules-table thead th` height; used when layout is unavailable. */
const SCHEDULE_HEADER_HEIGHT = 39;
const OVERSCAN = 8;

export interface TableWindow {
  start: number;
  end: number;
}

/** Pure row window so the 1 000-row behaviour is testable without a browser. */
export function tableWindow(
  total: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight = SCHEDULE_ROW_HEIGHT,
  overscan = OVERSCAN,
): TableWindow {
  if (total <= 0) return { start: 0, end: 0 };
  const height = viewportHeight > 0 ? viewportHeight : rowHeight * 10;
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.min(total, Math.ceil((scrollTop + height) / rowHeight) + overscan);
  return { start, end: Math.max(start, end) };
}

export interface PanelTableOptions {
  columns: readonly ScheduleColumnView[];
  entries: readonly ScheduleDisplayEntry[];
  totals: readonly ScheduleTotalValue[];
  caption: string;
  /** Session-selected data row id (workspace table only). */
  selectedRowId?: string | null;
  /** Single click, Enter or Space selects a data row without navigating. */
  onSelectRow?: (row: ScheduleRow) => void;
  /** Double-click activates a data row using the existing navigation target. */
  onActivateRow?: (row: ScheduleRow) => void;
  /** Empty-state text when the entries are empty. */
  emptyText?: string;
  /** Every result row, for the per-unit footer split; entries are a fallback. */
  rows?: readonly ScheduleRow[];
  /** Hide the Category column (the dock omits it for category grouping). */
  omitCategoryColumn?: boolean;
  /** Session collapse state for group headers, keyed by schedule group key. */
  collapsedGroups?: (groupKey: string) => boolean;
  onToggleGroup?: (groupKey: string) => void;
}

export interface PanelTableSettleOptions {
  /** Scroll offsets restored after the wrapper is attached. */
  scrollTop?: number;
  scrollLeft?: number;
  /** Group or row focused before a re-render, restored once attached. */
  focusedGroupKey?: string | null;
  focusedRowId?: string | null;
  /** Selected data row used when the previously focused row is gone. */
  fallbackRowId?: string | null;
}

type PanelTableSettler = (options: PanelTableSettleOptions) => void;
const tableSettlers = new WeakMap<HTMLElement, PanelTableSettler>();

/**
 * Settles a live table after its wrapper is attached: restores real scroll,
 * renders the virtual window from attached geometry and focuses the previous
 * focused row or group toggle (falling back to the selected row). Call directly
 * after appending the table; the initial deferred rAF then becomes a no-op.
 */
export function settlePanelTable(wrap: HTMLElement, options: PanelTableSettleOptions = {}): void {
  tableSettlers.get(wrap)?.(options);
}

function spacer(columnCount: number, height: number): HTMLTableRowElement {
  const row = el("tr", "schedules-spacer");
  const cell = el("td");
  cell.colSpan = Math.max(1, columnCount);
  cell.style.height = `${height}px`;
  row.append(cell);
  return row;
}

export function panelTable(options: PanelTableOptions): HTMLElement {
  const { totals } = options;
  let entries = [...options.entries];
  if (options.collapsedGroups) {
    const visible: ScheduleDisplayEntry[] = [];
    let collapsed = false;
    for (const entry of options.entries) {
      if (entry.type === "group") {
        collapsed = options.collapsedGroups(entry.group.key);
        visible.push(entry);
      } else if (!collapsed) {
        visible.push(entry);
      }
    }
    entries = visible;
  }
  // The dock omits the Category column when the table is grouped by category:
  // the group header already names it on every row. Cells are remapped by
  // original column index so row values stay aligned with their headers.
  const visibleIndexes = options.columns
    .map((_column, index) => index)
    .filter(
      (index) => !(options.omitCategoryColumn && options.columns[index].field === "category"),
    );
  const columns = visibleIndexes.map((index) => options.columns[index]);
  const displayRow = (row: ScheduleRow): ScheduleRow =>
    visibleIndexes.length === options.columns.length
      ? row
      : { ...row, cells: visibleIndexes.map((index) => row.cells[index]) };
  const wrap = el("div", "schedules-table-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", options.caption);
  const table = el("table", "schedules-table");
  table.style.minWidth = `${Math.max(320, columns.length * 84)}px`;
  table.append(scheduleCaption(options.caption));
  const colgroup = el("colgroup");
  for (const column of columns) {
    const col = el("col");
    col.style.width = `${column.column.width ?? 12}%`;
    colgroup.append(col);
  }
  const thead = el("thead");
  thead.append(scheduleHead(columns));
  const tbody = el("tbody");
  table.append(colgroup, thead, tbody);
  if (totals.length) {
    const allRows =
      options.rows ??
      options.entries.flatMap((entry) => (entry.type === "group" ? entry.group.rows : [entry.row]));
    const tfoot = el("tfoot");
    for (const totalRow of panelTotalRows(allRows, totals).rows) {
      tfoot.append(scheduleTotalRow(totalRow.totals, columns, totalRow.label ?? undefined));
      const foot = scheduleFootRow(totalRow.totals, columns);
      if (foot) tfoot.append(foot);
    }
    table.append(tfoot);
  }
  wrap.append(table);

  const columnCount = Math.max(1, columns.length);
  if (!entries.length) {
    tbody.append(scheduleEmptyRow(columnCount, options.emptyText ?? t("schedules.table.noRows")));
    return wrap;
  }

  let frame = 0;
  let renderedStart = -1;
  let renderedEnd = -1;
  let selectedRowId = options.selectedRowId ?? null;
  const renderedRows = new Map<string, HTMLTableRowElement>();
  const renderedGroups = new Map<string, HTMLTableRowElement>();

  const selectRow = (row: ScheduleRow): void => {
    selectedRowId = row.rowId;
    for (const [id, rowElement] of renderedRows) {
      const selected = id === row.rowId;
      rowElement.classList.toggle("is-selected", selected);
      rowElement.setAttribute("aria-selected", String(selected));
    }
    options.onSelectRow?.(row);
  };

  const renderWindow = () => {
    const scrollTop = wrap.scrollTop;
    const scrollLeft = wrap.scrollLeft;
    const { start, end } = tableWindow(entries.length, scrollTop, wrap.clientHeight);
    if (start === renderedStart && end === renderedEnd && tbody.childElementCount > 0) return;
    renderedStart = start;
    renderedEnd = end;
    clear(tbody);
    renderedRows.clear();
    renderedGroups.clear();
    if (start > 0) tbody.append(spacer(columnCount, start * SCHEDULE_ROW_HEIGHT));
    for (const entry of entries.slice(start, end)) {
      if (entry.type === "group") {
        const groupRow = scheduleGroupRowElement(entry.group, columnCount, {
          collapsed: options.collapsedGroups?.(entry.group.key) ?? false,
          onToggle: options.onToggleGroup
            ? () => options.onToggleGroup?.(entry.group.key)
            : undefined,
          expandSubtotals: true,
        });
        groupRow.dataset.groupKey = entry.group.key;
        renderedGroups.set(entry.group.key, groupRow);
        tbody.append(groupRow);
      } else {
        const sourceRow = entry.row;
        const rowElement = scheduleRowElement(displayRow(sourceRow), columns, {
          selected: sourceRow.rowId === selectedRowId,
          onSelect: options.onSelectRow ? () => selectRow(sourceRow) : undefined,
          onActivate: options.onActivateRow ? () => options.onActivateRow?.(sourceRow) : undefined,
        });
        renderedRows.set(sourceRow.rowId, rowElement);
        tbody.append(rowElement);
      }
    }
    if (end < entries.length) {
      tbody.append(spacer(columnCount, (entries.length - end) * SCHEDULE_ROW_HEIGHT));
    }
    wrap.scrollTop = scrollTop;
    wrap.scrollLeft = scrollLeft;
  };

  const settle: PanelTableSettler = (request) => {
    if (typeof request.scrollTop === "number" && Number.isFinite(request.scrollTop)) {
      wrap.scrollTop = Math.max(0, request.scrollTop);
    }
    if (typeof request.scrollLeft === "number" && Number.isFinite(request.scrollLeft)) {
      wrap.scrollLeft = Math.max(0, request.scrollLeft);
    }
    const focusedGroupKey = request.focusedGroupKey ?? null;
    const focusedRowId = request.focusedRowId ?? null;
    let groupKey: string | null = null;
    let rowId: string | null = null;
    let targetIndex = -1;
    if (focusedGroupKey) {
      targetIndex = entries.findIndex(
        (entry) => entry.type === "group" && entry.group.key === focusedGroupKey,
      );
      if (targetIndex >= 0) groupKey = focusedGroupKey;
    } else if (focusedRowId) {
      const findRow = (candidate: string | null | undefined): number =>
        candidate
          ? entries.findIndex((entry) => entry.type === "row" && entry.row.rowId === candidate)
          : -1;
      rowId = focusedRowId;
      targetIndex = findRow(focusedRowId);
      if (targetIndex < 0) {
        rowId = request.fallbackRowId ?? null;
        targetIndex = findRow(rowId);
      }
    }
    if (targetIndex >= 0) {
      const height = wrap.clientHeight > 0 ? wrap.clientHeight : SCHEDULE_ROW_HEIGHT * 10;
      const measuredHeader =
        wrap.querySelector<HTMLElement>("thead")?.getBoundingClientRect().height ?? 0;
      const headerHeight =
        Number.isFinite(measuredHeader) && measuredHeader > 0
          ? measuredHeader
          : SCHEDULE_HEADER_HEIGHT;
      const top = targetIndex * SCHEDULE_ROW_HEIGHT;
      const bottom = top + SCHEDULE_ROW_HEIGHT;
      const current = wrap.scrollTop;
      if (top < current) {
        // Scroll position `top` places the row's content top directly below the
        // sticky header: row top = header + top, unobstructed viewport top =
        // scrollTop + header.
        wrap.scrollTop = top;
      } else if (headerHeight + bottom > current + height) {
        // The row bottom is at `headerHeight + bottom`; keep it inside the
        // viewport bottom, not merely `current + height`.
        wrap.scrollTop = Math.max(0, headerHeight + bottom - height);
      }
    }
    renderWindow();
    if (groupKey) {
      renderedGroups
        .get(groupKey)
        ?.querySelector<HTMLButtonElement>(".schedules-group-toggle")
        ?.focus({ preventScroll: true });
    } else if (rowId) {
      renderedRows.get(rowId)?.focus({ preventScroll: true });
    }
  };
  tableSettlers.set(wrap, settle);

  wrap.addEventListener(
    "scroll",
    () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderWindow();
      });
    },
    { passive: true },
  );
  renderWindow();
  requestAnimationFrame(renderWindow);
  return wrap;
}
