import { t, type MessageKey } from "../../../i18n";
import type { ItemKind } from "../../../model/types";
import { itemKindLabel } from "../../../model/measure";
import { store } from "../../../state/store";
import { showModal } from "../../../ui/dialogs";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import type { SelectionSnapshotProblem } from "../model/selectionTool";
import { analyzeSelectionCompositionAsync } from "../selectionResources";
import { TOOL_TYPE_META } from "../model/tool";
import type { ToolChestSource } from "../model/sourceFilter";
import { saveCompositionAsTool } from "../selectionTools";
import { setsForHome } from "../state";

/**
 * “Save as selection tool…” dialog: shows the composition type/count summary,
 * collects name, own set or new set and Project / This computer / Both, then
 * lets the controller write independent copies (one project undo step, one
 * confirmed local write). Mixed or unsupported selections are explained and
 * refused before any dialog field is shown.
 */

const PROBLEM_KEYS: Record<SelectionSnapshotProblem, MessageKey> = {
  empty: "toolChest.noSelection",
  tooFew: "toolChest.selection.problemTooFew",
  hidden: "toolChest.selection.problemHidden",
  schedule: "toolChest.selection.problemSchedule",
  unsupported: "toolChest.selection.problemUnsupported",
  crossPage: "toolChest.selection.problemCrossPage",
  mixedKinds: "toolChest.selection.problemMixedKinds",
  missingResource: "toolChest.selection.problemMissingResource",
  invalidResource: "toolChest.selection.problemInvalidResource",
};

export function selectionProblemMessage(problem: SelectionSnapshotProblem): string {
  return t(PROBLEM_KEYS[problem]);
}

export async function openSelectionToolSaveDialog(): Promise<boolean> {
  const project = store.project;
  if (!project || !store.ui.selection.length) {
    toast(t("toolChest.noSelection"), "warning");
    return false;
  }
  const analysis = await analyzeSelectionCompositionAsync(project, store.ui.selection);
  if (!analysis.ok) {
    toast(selectionProblemMessage(analysis.problem), "warning");
    return false;
  }
  const composition = analysis.composition;
  const projectWritable = !store.readOnly;
  const body = el("div", "form-stack toolchest-save-dialog toolchest-selection-save-body");
  const summaryRow = el("div", "toolchest-save-summary");
  summaryRow.append(
    el(
      "span",
      "toolchest-badge toolchest-badge-type toolchest-save-type",
      t(TOOL_TYPE_META.selection.labelKey),
    ),
    el(
      "p",
      "modal-message toolchest-selection-summary",
      [
        t("toolChest.selection.itemCount", { count: composition.snapshot.items.length }),
        t(
          composition.layerKind === "measure"
            ? "toolChest.selection.kindMeasure"
            : "toolChest.selection.kindDraw",
        ),
      ].join(" · "),
    ),
  );
  const kindLine = Object.entries(composition.counts)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([kind, count]) => `${count} × ${itemKindLabel(kind as ItemKind)}`)
    .join(" · ");
  summaryRow.append(el("p", "settings-note toolchest-selection-kinds", kindLine));
  summaryRow.append(el("p", "settings-note", t("toolChest.selection.saveSubtitle")));
  body.append(summaryRow);

  const nameField = el("label", "field");
  nameField.append(el("span", "field-label", t("toolChest.toolName")));
  const nameInput = el("input", "input") as HTMLInputElement;
  nameInput.type = "text";
  nameInput.maxLength = 120;
  nameInput.value = t("toolChest.selection.defaultName") as string;
  nameInput.dataset.selectionName = "";
  nameField.append(nameInput);
  body.append(nameField);

  const toolSetField = el("label", "field");
  toolSetField.append(el("span", "field-label", t("toolChest.toolSetLabel")));
  const setSelect = el("select", "select") as HTMLSelectElement;
  setSelect.dataset.selectionToolSet = "";
  setSelect.setAttribute("aria-label", t("toolChest.toolSetLabel"));
  const homes = { project: setsForHome("project"), local: setsForHome("local") };
  for (const home of ["project", "local"] as const) {
    const group = document.createElement("optgroup");
    group.label = t(home === "project" ? "toolChest.groupProject" : "toolChest.groupLocal");
    if (home === "project" && !projectWritable) group.disabled = true;
    for (const set of homes[home]) {
      const option = document.createElement("option");
      option.value = `${home}:${set.id}`;
      option.textContent = set.name;
      option.disabled = home === "project" && !projectWritable;
      group.append(option);
    }
    setSelect.append(group);
  }
  const newOption = document.createElement("option");
  newOption.value = "__new__";
  newOption.textContent = t("toolChest.toolNewSet");
  setSelect.append(newOption);
  if (![...setSelect.options].some((entry) => !entry.disabled && entry.value !== "__new__")) {
    setSelect.value = "__new__";
  }
  toolSetField.append(setSelect);
  body.append(toolSetField);

  const newSetField = el("label", "field");
  newSetField.append(el("span", "field-label", t("toolChest.newSetName")));
  const newSetInput = el("input", "input") as HTMLInputElement;
  newSetInput.type = "text";
  newSetInput.maxLength = 80;
  newSetInput.placeholder = t("toolChest.newSetName");
  newSetInput.dataset.selectionNewSetName = "";
  newSetField.append(newSetInput);
  body.append(newSetField);

  let newHome: ToolChestSource = projectWritable ? "project" : "local";
  const homeField = el("div", "field");
  homeField.append(el("span", "field-label", t("toolChest.setHome")));
  const homeRow = el("div", "toolchest-home-row");
  for (const value of ["project", "local"] as const) {
    const label = el("label", "check-row");
    const radio = el("input") as HTMLInputElement;
    radio.type = "radio";
    radio.name = "toolchest-selection-save-home";
    radio.value = value;
    radio.checked = value === newHome;
    radio.disabled = value === "project" && !projectWritable;
    radio.addEventListener("change", () => {
      newHome = value;
    });
    label.append(
      radio,
      el(
        "span",
        "",
        t(value === "project" ? "toolChest.setHomeProject" : "toolChest.setHomeLocal"),
      ),
    );
    homeRow.append(label);
  }
  homeField.append(homeRow);
  body.append(homeField);

  const bothRow = el("label", "check-row");
  const bothCheck = el("input") as HTMLInputElement;
  bothCheck.type = "checkbox";
  bothCheck.disabled = !projectWritable;
  bothRow.append(bothCheck, el("span", "", t("toolChest.bothHomes")));
  body.append(bothRow);

  const syncCreating = () => {
    const creating = setSelect.value === "__new__";
    newSetField.hidden = !creating;
    homeField.hidden = !creating;
    bothRow.hidden = !creating || !projectWritable;
  };
  setSelect.addEventListener("change", syncCreating);
  syncCreating();

  if (!projectWritable) {
    body.append(el("p", "settings-note", t("toolChest.selection.viewOnlyLocalHint")));
  }

  const result = await showModal({
    title: t("toolChest.selection.saveTitle"),
    body,
    wide: true,
    className: "toolchest-selection-save-dialog",
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.selection.saveButton"), value: "save", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "save") return null;
      if (!nameInput.value.trim()) return t("dialogs.textRequired");
      if (setSelect.value === "__new__" && !newSetInput.value.trim()) {
        return t("dialogs.textRequired");
      }
      return null;
    },
  });
  if (result !== "save") return false;

  const creating = setSelect.value === "__new__";
  const selectedHome: ToolChestSource = setSelect.value.startsWith("project:")
    ? "project"
    : "local";
  const home: ToolChestSource = creating ? newHome : selectedHome;
  if (home === "project" && !projectWritable) {
    toast(t("viewOnly.disabled"), "warning");
    return false;
  }
  const setId = creating ? undefined : setSelect.value.split(":")[1];
  const both = creating && bothCheck.checked && projectWritable;
  const targetHomes = both ? (["project", "local"] as const) : [home];
  const setIds = creating ? {} : { [home]: setId };
  const saved = await saveCompositionAsTool({
    name: nameInput.value.replace(/\s+/g, " ").trim().slice(0, 120),
    homes: [...targetHomes],
    setIds,
    newSetName: creating ? newSetInput.value.trim().slice(0, 80) : undefined,
  });
  if (!saved) {
    toast(t("toolChest.selection.saveFailed"), "warning");
    return false;
  }
  toast(t("toolChest.selection.saved"), "success");
  return true;
}
