import { t } from "../../../i18n";
import { loadLocalToolSets } from "../../../io/toolChestLibrary";
import { store } from "../../../state/store";
import { getToolChestActiveSet } from "../../../state/toolChestSession";
import { el } from "../../../ui/dom";
import {
  compatibleToolChestTargets,
  defaultToolChestTarget,
  toolChestTargetFromKey,
  toolChestTargetKey,
  type ToolChestTarget,
} from "../model/saveAsToolChest";
import type { TakeoffTemplateDestination } from "../model/saveAsPlan";

/** Checkbox + compatible-set picker for “Also add as a tool in Tool Chest”. */
export interface SaveAsToolChestSection {
  element: HTMLElement;
  updateDestination: (destination: TakeoffTemplateDestination) => void;
  currentTarget: () => ToolChestTarget | null;
  isValid: () => boolean;
}

export function createSaveAsToolChestSection(): SaveAsToolChestSection {
  const projectSets = store.project?.toolChest?.sets ?? [];
  const localSets = loadLocalToolSets();
  const section = el("div", "field takeoff-save-template-toolchest");

  const checkRow = el("label", "check-row");
  const checkbox = el("input");
  checkbox.type = "checkbox";
  checkbox.dataset.saveTemplateAddToolChest = "";
  checkRow.append(checkbox, el("span", "", t("takeoffTemplates.saveAs.addToToolChest")));
  section.append(checkRow);

  const selectField = el("label", "field");
  selectField.append(el("span", "field-label", t("takeoffTemplates.saveAs.toolSet")));
  const select = el("select", "select") as HTMLSelectElement;
  select.dataset.saveTemplateToolChestSet = "";
  select.setAttribute("aria-label", t("takeoffTemplates.saveAs.toolSet"));
  selectField.append(select);
  section.append(selectField);

  const summary = el("p", "settings-note", t("takeoffTemplates.saveAs.toolSetSummary"));
  const noneHint = el("p", "settings-note takeoff-save-template-toolchest-hint");
  section.append(summary, noneHint);

  let targets: ToolChestTarget[] = [];
  let selectedKey = "";

  const render = (destination: TakeoffTemplateDestination): void => {
    targets = compatibleToolChestTargets(destination, projectSets, localSets);
    const selected =
      toolChestTargetFromKey(targets, selectedKey) ??
      defaultToolChestTarget(targets, getToolChestActiveSet());
    selectedKey = selected ? toolChestTargetKey(selected) : "";
    select.replaceChildren();
    for (const source of ["project", "local"] as const) {
      const group = targets.filter((target) => target.source === source);
      if (!group.length) continue;
      const optgroup = document.createElement("optgroup");
      optgroup.label = t(source === "project" ? "toolChest.groupProject" : "toolChest.groupLocal");
      for (const target of group) {
        const option = document.createElement("option");
        option.value = toolChestTargetKey(target);
        option.textContent = target.setName;
        optgroup.append(option);
      }
      select.append(optgroup);
    }
    if (selectedKey) select.value = selectedKey;
    const none = targets.length === 0;
    if (none) checkbox.checked = false;
    checkbox.disabled = none;
    select.disabled = none;
    selectField.hidden = none;
    summary.hidden = none;
    noneHint.hidden = !none;
    noneHint.textContent = t("takeoffTemplates.saveAs.toolSetNone");
  };

  select.addEventListener("change", () => {
    selectedKey = select.value;
  });

  const chosenTarget = (): ToolChestTarget | null => {
    if (!targets.length) return null;
    return (
      toolChestTargetFromKey(targets, selectedKey) ??
      defaultToolChestTarget(targets, getToolChestActiveSet())
    );
  };

  return {
    element: section,
    updateDestination: render,
    currentTarget: () => (checkbox.checked ? chosenTarget() : null),
    isValid: () => !checkbox.checked || chosenTarget() !== null,
  };
}
