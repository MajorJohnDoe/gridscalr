import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { t } from "../../../i18n";
import { helpTip } from "../../helpTip";

/** Shared V5 Objects head, search placement, New object and add row. */
export function objectHead(
  layout: "lens" | "settings",
  searchElement: HTMLElement,
): { nodes: HTMLElement[]; newButton: HTMLButtonElement } {
  const newButton = el("button", "d-btn is-small is-primary takeoff-object-new");
  newButton.type = "button";
  newButton.innerHTML = `${icon("plus", 14)}<span>${t("takeoffSettings.objects.newObject")}</span>`;
  const lead =
    layout === "lens"
      ? el("p", "d-lead", t("takeoffSettings.objects.intro"))
      : el("p", "settings-note d-settings-desc", t("takeoffSettings.objects.settingsIntro"));
  const head = el("div", "d-head-row takeoff-object-head");
  if (layout === "lens") {
    const titles = el("div", "takeoff-object-head-text");
    titles.append(el("h3", "d-section-title", t("takeoffSettings.objects.title")), lead);
    head.append(titles, newButton);
    return { nodes: [head], newButton };
  }
  const title = el("h3", "d-section-title", t("takeoffSettings.objects.title"));
  title.append(helpTip(t("takeoffSettings.objects.title"), t("takeoffDialog.help.objects")));
  const actions = el("div", "d-inline takeoff-object-head-actions");
  actions.append(searchElement, newButton);
  head.append(title, actions);
  return { nodes: [head, lead], newButton };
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
