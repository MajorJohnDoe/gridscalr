import { t } from "../../../i18n";
import { loadLocalToolSets } from "../../../io/toolChestLibrary";
import { store } from "../../../state/store";
import { getToolChestActiveSet } from "../../../state/toolChestSession";
import { el } from "../../../ui/dom";
import { v5Check, v5Field, v5Select } from "../../dialogHost";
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
  const section = el("div", "d-card takeoff-save-template-toolchest");
  const pad = el("div", "d-card-pad d-stack");
  section.append(pad);

  const check = v5Check(t("takeoffTemplates.saveAs.addToToolChest"), false, () => undefined);
  check.input.dataset.saveTemplateAddToolChest = "";
  pad.append(check.element);

  const select = v5Select([], "", t("takeoffTemplates.saveAs.toolSet"));
  select.dataset.saveTemplateToolChestSet = "";
  const selectField = v5Field(t("takeoffTemplates.saveAs.toolSet"), select);
  pad.append(selectField);

  const summary = el("p", "d-hint", t("takeoffTemplates.saveAs.toolSetSummary"));
  const noneHint = el("p", "d-hint takeoff-save-template-toolchest-hint");
  pad.append(summary, noneHint);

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
    if (none) check.input.checked = false;
    check.input.disabled = none;
    select.disabled = none;
    selectField.hidden = none;
    summary.hidden = none;
    noneHint.hidden = !none;
    noneHint.textContent = none ? t("takeoffTemplates.saveAs.toolSetNone") : "";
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
    currentTarget: () => (check.input.checked ? chosenTarget() : null),
    isValid: () => !check.input.checked || chosenTarget() !== null,
  };
}
