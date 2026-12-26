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
 * cannot drift. Headers are real `th` cells and group rows name their subtotal.
 * Interactive workspace rows are focusable table rows with `aria-selected`;
 * dock and builder previews pass no interaction options and stay read-only.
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

function firstCell(row: ScheduleRow, columns: readonly ScheduleColumnView[]): HTMLTableCellElement {
  const cell = el("td", "schedules-first-cell", cellText(row.cells[0]));
  if (columns[0]?.invalid) cell.classList.add("is-invalid");
  return cell;
}

export interface ScheduleRowInteraction {
  selected?: boolean;
  /** Single click, Enter or Space selects the row only (no navigation). */
  onSelect?: () => void;
  /** Double-click activates the row using the existing navigation target. */
  onActivate?: () => void;
}

function isControlTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest("button, a, input, select, textarea"));
}

function applyRowInteraction(
  element: HTMLTableRowElement,
  row: ScheduleRow,
  options: ScheduleRowInteraction,
): void {
  const selectable = Boolean(options.onSelect || options.onActivate);
  if (!selectable) return;
  element.classList.add("is-interactive");
  if (options.selected) element.classList.add("is-selected");
  element.dataset.rowId = row.rowId;
  element.tabIndex = 0;
  element.setAttribute("role", "row");
  element.setAttribute("aria-selected", String(Boolean(options.selected)));
  if (options.onSelect) {
    const select = (): void => {
      element.focus({ preventScroll: true });
      options.onSelect?.();
    };
    element.addEventListener("click", (event) => {
      if (isControlTarget(event.target)) return;
      select();
    });
    element.addEventListener("keydown", (event) => {
      if (event.target !== element) return;
      if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
      event.preventDefault();
      select();
    });
  }
  if (options.onActivate) {
    element.addEventListener("dblclick", (event) => {
      if (isControlTarget(event.target)) return;
      event.preventDefault();
      options.onActivate?.();
    });
  }
}

export function scheduleRowElement(
  row: ScheduleRow,
  columns: readonly ScheduleColumnView[],
  options: ScheduleRowInteraction = {},
): HTMLTableRowElement {
  const element = el("tr", "schedules-row");
  element.append(firstCell(row, columns));
  for (let index = 1; index < columns.length; index += 1) {
    const cell = el("td", columns[index].numeric ? "is-numeric" : "");
    cell.textContent = cellText(row.cells[index]);
    if (columns[index].invalid) cell.classList.add("is-invalid");
    element.append(cell);
  }
  applyRowInteraction(element, row, options);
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
