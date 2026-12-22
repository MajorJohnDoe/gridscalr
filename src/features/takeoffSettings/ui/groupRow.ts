import { el } from "../../../ui/dom";
import { t, type MessageKey } from "../../../i18n";
import { helpTip } from "../../helpTip";

/**
 * One group subhead row of the Objects table ("Measured objects" / "Counted
 * objects"), with the (?) help trigger that explains what the group collects.
 * Split out of `objects.ts` so that file stays inside its line budget.
 */
export function objectGroupRow(label: string, helpKey: MessageKey): HTMLTableRowElement {
  const row = el("tr", "takeoff-object-group d-group-row");
  const cell = el("td", "takeoff-object-group-cell");
  cell.colSpan = 4;
  cell.textContent = label;
  cell.append(helpTip(label, t(helpKey)));
  row.append(cell);
  return row;
}
