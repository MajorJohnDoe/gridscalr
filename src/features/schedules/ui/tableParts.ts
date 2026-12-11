import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import {
  placeTotals,
  unmatchedTotalText,
  type ScheduleColumnView,
  type ScheduleGroup,
  type ScheduleRow,
  type ScheduleTotalValue,
} from "../model";
import { expandedDisplayTotals } from "./panelTotals";

/**
 * Table pieces shared by the live panel and the builder preview, so the two
 * cannot drift. Headers are real `th` cells, group rows name their subtotal and
 * a row that can be revealed carries a real button instead of a clickable `tr`.
 */

export function scheduleCaption(text: string): HTMLTableCaptionElement {
  const caption = el("caption", "schedules-visually-hidden", text);
  return caption;
}

export function scheduleHead(columns: readonly ScheduleColumnView[]): HTMLTableRowElement {
  const row = el("tr");
  for (const column of columns) {
    const th = el("th");
    th.scope = "col";
    th.textContent = column.label;
    if (column.invalid) {
      th.classList.add("is-invalid");
      th.title = t("schedules.invalidField", { field: column.field });
    }
    row.append(th);
  }
  return row;
}

function cellText(cell: ScheduleRow["cells"][number] | undefined): string {
  return cell?.text ?? "";
}

function firstCell(
  row: ScheduleRow,
  columns: readonly ScheduleColumnView[],
  onNavigate?: (row: ScheduleRow) => void,
): HTMLTableCellElement {
  const cell = el("td", "schedules-first-cell");
  const text = cellText(row.cells[0]);
  if (onNavigate) {
    const button = el("button", "schedules-row-link", text || t("schedules.table.reveal"));
    button.type = "button";
    button.title = text || t("schedules.table.reveal");
    button.addEventListener("click", () => onNavigate(row));
    cell.append(button);
  } else {
    cell.textContent = text;
  }
  if (columns[0]?.invalid) cell.classList.add("is-invalid");
  return cell;
}

export function scheduleRowElement(
  row: ScheduleRow,
  columns: readonly ScheduleColumnView[],
  onNavigate?: (row: ScheduleRow) => void,
): HTMLTableRowElement {
  const element = el("tr", "schedules-row");
  element.append(firstCell(row, columns, onNavigate));
  for (let index = 1; index < columns.length; index += 1) {
    const cell = el("td", columns[index].numeric ? "is-numeric" : "");
    cell.textContent = cellText(row.cells[index]);
    if (columns[index].invalid) cell.classList.add("is-invalid");
    element.append(cell);
  }
  return element;
}

export interface ScheduleGroupRowOptions {
  /** Render the label as a collapse toggle (dock panel only). */
  collapsed?: boolean;
  onToggle?: () => void;
  /** Show subtotals split per unit, with the unit beside each value. */
  expandSubtotals?: boolean;
}

export function scheduleGroupRowElement(
  group: ScheduleGroup,
  columnCount: number,
  options: ScheduleGroupRowOptions = {},
): HTMLTableRowElement {
  const row = el("tr", "schedules-group-row");
  const cell = el("td");
  cell.colSpan = Math.max(1, columnCount);
  if (options.onToggle) {
    const toggle = el("button", "schedules-group-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", String(!options.collapsed));
    toggle.setAttribute(
      "aria-label",
      t(options.collapsed ? "schedules.table.groupExpand" : "schedules.table.groupCollapse", {
        group: group.label,
      }),
    );
    const caret = el("span", "schedules-group-caret");
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = options.collapsed ? "▸" : "▾";
    toggle.append(caret, el("span", "schedules-group-label", group.label));
    toggle.addEventListener("click", () => options.onToggle?.());
    cell.append(toggle);
  } else {
    cell.append(el("span", "schedules-group-label", group.label));
  }
  cell.append(el("span", "schedules-group-count", String(group.rows.length)));
  const subtotals = options.expandSubtotals
    ? expandedDisplayTotals(group.rows, group.subtotals)
    : group.subtotals;
  for (const subtotal of subtotals) {
    cell.append(el("span", "schedules-group-total", `${subtotal.label}: ${subtotal.text}`));
  }
  row.append(cell);
  return row;
}

export function scheduleTotalRow(
  totals: readonly ScheduleTotalValue[],
  columns: readonly ScheduleColumnView[],
  labelText?: string,
): HTMLTableRowElement {
  const row = el("tr", "schedules-total-row");
  const label = el("th", "schedules-total-label", labelText ?? t("schedules.table.total"));
  label.scope = "row";
  row.append(label);
  const placement = placeTotals(columns, totals);
  for (let index = 1; index < columns.length; index += 1) {
    const total = placement.placed[index];
    const cell = el("td", columns[index].numeric ? "is-numeric" : "");
    cell.textContent = total?.text ?? "";
    if (total?.mixedUnits) {
      cell.classList.add("is-mixed");
      cell.title = t("schedules.mixedUnits");
    }
    row.append(cell);
  }
  return row;
}

/**
 * Foot line for totals that have no visible column. The computed total text is
 * displayed as-is; the row is absent when every total has a column (F-126).
 */
export function scheduleFootRow(
  totals: readonly ScheduleTotalValue[],
  columns: readonly ScheduleColumnView[],
): HTMLTableRowElement | null {
  const unmatched = placeTotals(columns, totals).unmatched;
  if (!unmatched.length) return null;
  const row = el("tr", "schedules-foot-row");
  const cell = el("td", "schedules-foot-cell", unmatchedTotalText(unmatched));
  cell.colSpan = Math.max(1, columns.length);
  row.append(cell);
  return row;
}

export function scheduleEmptyRow(columnCount: number, text: string): HTMLTableRowElement {
  const row = el("tr", "schedules-empty-row");
  const cell = el("td");
  cell.colSpan = Math.max(1, columnCount);
  cell.textContent = text;
  row.append(cell);
  return row;
}
