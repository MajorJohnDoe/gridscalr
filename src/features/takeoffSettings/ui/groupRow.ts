import { el } from "../../../ui/dom";
import { t, type MessageKey } from "../../../i18n";
import { helpTip } from "../../helpTip";

/**
 * One group subhead row of the Objects table ("Measured objects" / "Counted
 * objects"), with the row count pill and the (?) help trigger that explains
 * what the group collects.
 */
export function objectGroupRow(
  label: string,
  helpKey: MessageKey,
  count: number,
  columns: number,
): HTMLTableRowElement {
  const row = el("tr", "takeoff-object-group d-group-row");
  const cell = el("td", "takeoff-object-group-cell");
  cell.colSpan = columns;
  const labelText = t(helpKey);
  const text = el("span", "takeoff-object-group-label", label);
  cell.append(text, helpTip(label, labelText), el("span", "dlg-count", String(count)));
  row.append(cell);
  return row;
}
