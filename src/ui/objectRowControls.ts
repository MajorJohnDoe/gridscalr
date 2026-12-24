import { t } from "../i18n";
import { el } from "./dom";
import { icon } from "./icons";
import { showPopover, type PopoverItem } from "./popover";

/**
 * Shared V5 Objects row fragments. Measured rows (settings Objects tab and
 * Mängd lens) and counted rows build the same compact edit row and action
 * cell through these helpers, so aria wiring and edit toggling stay aligned.
 */

export function objectEditField(label: string, control: HTMLElement, extra: string): HTMLElement {
  const field = el("label", `d-field takeoff-object-edit-field ${extra}`);
  field.append(el("span", "d-label", label), control);
  return field;
}

export function objectEditRow(options: {
  id: string;
  idPrefix: string;
  hidden: boolean;
  columns: number;
  fields: HTMLElement[];
}): HTMLTableRowElement {
  const row = el("tr", "takeoff-object-edit-row");
  row.dataset.editFor = options.id;
  row.id = `${options.idPrefix}-edit-${options.id}`;
  row.hidden = options.hidden;
  const cell = el("td");
  cell.colSpan = options.columns;
  const panel = el("div", "takeoff-object-edit");
  panel.append(...options.fields);
  cell.append(panel);
  row.append(cell);
  return row;
}

export function objectActionsCell(options: {
  id: string;
  name: string;
  editRow: HTMLTableRowElement;
  onEditingChange: (id: string, open: boolean) => void;
  menuItems: () => PopoverItem[];
}): HTMLTableCellElement {
  const cell = el("td", "takeoff-object-actions actions");
  const editButton = el(
    "button",
    "d-btn is-small is-ghost takeoff-object-edit-btn",
    t("takeoffSettings.objects.edit"),
  );
  editButton.type = "button";
  editButton.dataset.objectControl = "edit";
  editButton.setAttribute(
    "aria-label",
    t("takeoffSettings.objects.editAria", { name: options.name }),
  );
  editButton.setAttribute("aria-expanded", String(!options.editRow.hidden));
  editButton.setAttribute("aria-controls", options.editRow.id);
  editButton.classList.toggle("is-active", !options.editRow.hidden);

  const moreButton = el("button", "d-iconbtn sm takeoff-object-more");
  moreButton.type = "button";
  moreButton.dataset.objectControl = "more";
  moreButton.title = t("takeoffSettings.objects.moreActions", { name: options.name });
  moreButton.setAttribute("aria-label", moreButton.title);
  moreButton.innerHTML = icon("moreHorizontal", 14);

  const setOpen = (open: boolean) => {
    options.editRow.hidden = !open;
    editButton.setAttribute("aria-expanded", String(open));
    editButton.classList.toggle("is-active", open);
    options.onEditingChange(options.id, open);
  };
  editButton.addEventListener("click", () => {
    const open = Boolean(options.editRow.hidden);
    setOpen(open);
    if (open) options.editRow.querySelector<HTMLElement>("input, select")?.focus();
    else editButton.focus();
  });
  moreButton.addEventListener("click", () => showPopover(moreButton, options.menuItems()));
  cell.append(editButton, moreButton);
  return cell;
}

export function objectEmptyRow(message: string, columns: number): HTMLTableRowElement {
  const row = el("tr", "takeoff-object-empty");
  const cell = el("td", "", message);
  cell.colSpan = columns;
  row.append(cell);
  return row;
}

export function adaptCountedRow(
  row: HTMLTableRowElement,
  layout: "lens" | "settings",
): HTMLTableRowElement {
  const cells = [...row.children] as HTMLTableCellElement[];
  const name = el("td", cells[0].className);
  name.append(...cells[0].childNodes);
  const label = t(
    layout === "settings"
      ? "takeoffSettings.objects.countTypeKind"
      : "takeoffSettings.objects.counted",
  );
  const kind = el("td", "takeoff-object-kind");
  kind.append(el("span", "d-pill takeoff-object-type", label));
  const unit = layout === "settings" ? [el("td", "takeoff-object-unit", t("unit.pcs"))] : [];
  row.replaceChildren(name, kind, ...unit, ...cells.slice(1));
  row.querySelector("input")?.setAttribute("data-object-control", "name");
  row.querySelector("select")?.setAttribute("data-object-control", "glyph");
  return row;
}
