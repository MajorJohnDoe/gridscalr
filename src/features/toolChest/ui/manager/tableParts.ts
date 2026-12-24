import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ManagerContext } from "./context";

/** Table header cells, select-all control and footer note for the table view. */

export function columnHeaders(allSelected: boolean, ctx: ManagerContext): HTMLTableSectionElement {
  const thead = el("thead") as HTMLTableSectionElement;
  const row = el("tr") as HTMLTableRowElement;
  const selectCell = el("th") as HTMLTableCellElement;
  selectCell.className = "mgr-col-select";
  selectCell.scope = "col";
  const selectAll = el(
    "button",
    `mgr-table-check${allSelected ? " is-checked" : ""}`,
  ) as HTMLButtonElement;
  selectAll.type = "button";
  selectAll.setAttribute("role", "checkbox");
  selectAll.setAttribute("aria-checked", String(allSelected));
  const label = t("toolChest.mgr.selectAllVisible");
  selectAll.title = label;
  selectAll.setAttribute("aria-label", label);
  selectAll.innerHTML = icon("check", 12);
  selectAll.addEventListener("click", () => ctx.selectAllVisible(!allSelected));
  selectCell.append(selectAll);
  row.append(selectCell);
  for (const [key, className] of [
    ["toolChest.mgr.col.name", ""],
    ["toolChest.mgr.col.type", ""],
    ["toolChest.mgr.col.mode", ""],
    ["toolChest.mgr.col.group", ""],
    ["toolChest.mgr.col.home", ""],
    ["toolChest.mgr.col.size", "num"],
    ["toolChest.mgr.col.changed", ""],
  ] as const) {
    const cell = el("th", className, t(key));
    cell.scope = "col";
    row.append(cell);
  }
  const actionsHead = el(
    "th",
    "mgr-col-actions",
    t("toolChest.mgr.col.actions"),
  ) as HTMLTableCellElement;
  actionsHead.scope = "col";
  row.append(actionsHead);
  thead.append(row);
  return thead;
}

export function tableFooter(visible: number, total: number): HTMLElement {
  const note = el("div", "mgr-table-footer-note");
  note.append(
    el("span", "", t("toolChest.mgr.tableFooterCount", { visible, total })),
    el("span", "", t("toolChest.mgr.tableFooterHint")),
  );
  return note;
}
