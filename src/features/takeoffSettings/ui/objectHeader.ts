import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { t } from "../../../i18n";

/** Shared V5 Objects New object control and add row. */
export function objectNewButton(): HTMLButtonElement {
  const button = el("button", "d-btn is-small is-primary takeoff-object-new");
  button.type = "button";
  button.innerHTML = `${icon("plus", 14)}<span>${t("takeoffSettings.objects.newObject")}</span>`;
  return button;
}

export function objectAddForm(idPrefix: string, newButton: HTMLButtonElement) {
  const add = el("div", "takeoff-object-add");
  add.id = `${idPrefix}-add`;
  add.setAttribute("role", "group");
  add.setAttribute("aria-label", t("takeoffSettings.objects.newObject"));
  const addRow = el("div", "input-row");
  const addName = el("input", "d-input");
  addName.type = "text";
  addName.placeholder = t("takeoffSettings.objects.newName");
  addName.setAttribute("aria-label", t("takeoffSettings.objects.newName"));
  const addKind = el("select", "d-select");
  addKind.setAttribute("aria-label", t("takeoffSettings.objects.kind"));
  addKind.append(
    option("measure", t("takeoffSettings.objects.measured"), true),
    option("count", t("takeoffSettings.objects.counted")),
  );
  const addButton = el("button", "d-btn is-small is-primary", t("takeoffSettings.objects.add"));
  addButton.type = "button";
  addRow.append(addName, addKind, addButton);
  add.append(addRow);
  let addOpen = true;
  newButton.setAttribute("aria-controls", add.id);
  newButton.setAttribute("aria-expanded", "true");
  const setAddOpen = (open: boolean) => {
    addOpen = open;
    add.hidden = !open;
    newButton.setAttribute("aria-expanded", String(open));
  };
  newButton.addEventListener("click", () => {
    if (!addOpen) setAddOpen(true);
    addName.focus();
  });
  return { add, addName, addKind, addButton, setAddOpen };
}
