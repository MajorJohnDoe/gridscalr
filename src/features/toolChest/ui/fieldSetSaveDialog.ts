import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { openDlg, v5ChoiceGroup, v5Check, v5Notice, v5Pill } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { saveFieldSetTool } from "../fieldSetTools";
import type { ToolChestSource } from "../model/sourceFilter";
import { setsForHome } from "../state";

/**
 * “Save as field-set tool…” dialog, shared by the Fields dialog field-set
 * rows and the Tool Chest “Add field-set tool…” entry. It picks a
 * project field set, names the tool, chooses an own set (or creates one) and
 * a home: Project, This computer or Both. The controller owns the writes; a
 * project save is one undo step and a local save is one app-local write.
 */

export interface FieldSetSaveDialogOptions {
  /** Preselected target home/set from the Tool Chest set menu. */
  home?: ToolChestSource;
  setId?: string;
  /** Preselected field set from the Fields dialog row. */
  fieldSetId?: string;
}

export async function openFieldSetToolSaveDialog(
  options: FieldSetSaveDialogOptions = {},
): Promise<boolean> {
  const project = store.project;
  if (!project) return false;
  if (!project.fieldSets.length) {
    toast(t("toolChest.fieldSet.noFieldSets"), "warning");
    return false;
  }
  const projectWritable = !store.readOnly;
  const fieldSets = project.fieldSets;
  const initialSet = fieldSets.find((entry) => entry.id === options.fieldSetId) ?? fieldSets[0];

  const body = el("div", "d-stack toolchest-save-dialog toolchest-fieldset-save-body");
  const summaryRow = el("div", "d-card d-card-pad toolchest-save-summary");
  summaryRow.append(
    v5Pill(t("toolChest.type.fieldSet"), "accent"),
    el("p", "d-lead", t("toolChest.fieldSet.saveSubtitle")),
  );
  body.append(summaryRow);

  const setField = el("label", "d-field");
  setField.append(el("span", "d-label", t("toolChest.fieldSet.fieldSetLabel")));
  const fieldSetSelect = el("select", "d-select") as HTMLSelectElement;
  fieldSetSelect.dataset.fieldSetSelect = "";
  fieldSetSelect.setAttribute("aria-label", t("toolChest.fieldSet.fieldSetLabel"));
  for (const set of fieldSets) {
    const option = document.createElement("option");
    option.value = set.id;
    const count = set.fieldIds.filter((id) =>
      project.fieldDefinitions.some((field) => field.id === id && field.scope === set.scope),
    ).length;
    option.textContent = `${set.name} (${t("toolChest.fieldSet.fieldCount", { count })})`;
    fieldSetSelect.append(option);
  }
  fieldSetSelect.value = initialSet.id;
  setField.append(fieldSetSelect);
  body.append(setField);

  const nameField = el("label", "d-field");
  nameField.append(el("span", "d-label", t("toolChest.toolName")));
  const nameInput = el("input", "d-input") as HTMLInputElement;
  nameInput.type = "text";
  nameInput.maxLength = 120;
  nameInput.value = initialSet.name.slice(0, 120);
  nameInput.dataset.fieldSetName = "";
  let lastDefaultName = nameInput.value;
  let nameEdited = false;
  nameInput.addEventListener("input", () => {
    nameEdited = true;
  });
  fieldSetSelect.addEventListener("change", () => {
    const chosen = fieldSets.find((entry) => entry.id === fieldSetSelect.value);
    if (!chosen) return;
    if (!nameEdited || !nameInput.value.trim() || nameInput.value === lastDefaultName) {
      nameInput.value = chosen.name.slice(0, 120);
      lastDefaultName = nameInput.value;
      nameEdited = false;
    }
  });
  nameField.append(nameInput);
  body.append(nameField);

  const toolSetField = el("label", "d-field");
  toolSetField.append(el("span", "d-label", t("toolChest.toolSetLabel")));
  const setSelect = el("select", "d-select") as HTMLSelectElement;
  setSelect.dataset.fieldSetToolSet = "";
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
  const preferredHome: ToolChestSource =
    options.home === "project" && !projectWritable
      ? "local"
      : (options.home ?? (projectWritable ? "project" : "local"));
  if (options.setId) {
    const target = `${preferredHome}:${options.setId}`;
    if ([...setSelect.options].some((entry) => entry.value === target && !entry.disabled)) {
      setSelect.value = target;
    }
  }
  if (![...setSelect.options].some((entry) => entry.value === setSelect.value && !entry.disabled)) {
    const firstEnabled = [...setSelect.options].find(
      (entry) => !entry.disabled && entry.value !== "__new__",
    );
    setSelect.value = firstEnabled ? firstEnabled.value : "__new__";
  }
  toolSetField.append(setSelect);
  body.append(toolSetField);

  const newSetField = el("label", "d-field");
  const newSetInput = el("input", "d-input") as HTMLInputElement;
  newSetInput.type = "text";
  newSetInput.maxLength = 80;
  newSetInput.placeholder = t("toolChest.newSetName");
  newSetInput.dataset.fieldSetNewSetName = "";
  newSetField.append(el("span", "d-label", t("toolChest.newSetName")), newSetInput);
  body.append(newSetField);

  let newHome: ToolChestSource = projectWritable ? "project" : "local";
  const homeField = el("div", "d-field");
  homeField.append(el("span", "d-label", t("toolChest.setHome")));
  const homeRow = v5ChoiceGroup<ToolChestSource>(
    "toolchest-fieldset-save-home",
    [
      {
        value: "project",
        title: t("toolChest.setHomeProject"),
        icon: "folder",
        disabled: !projectWritable,
      },
      { value: "local", title: t("toolChest.setHomeLocal"), icon: "monitor" },
    ],
    newHome,
    (value) => {
      newHome = value;
    },
    {
      ariaLabel: t("toolChest.setHome"),
      className: "d-choice-grid toolchest-home-row",
    },
  );
  homeField.append(homeRow.element);
  body.append(homeField);

  const both = v5Check(t("toolChest.bothHomes"), false, () => undefined, {
    className: "toolchest-both-row",
    disabled: !projectWritable,
  });
  body.append(both.element);

  const syncCreating = () => {
    const creating = setSelect.value === "__new__";
    newSetField.hidden = !creating;
    homeField.hidden = !creating;
    both.element.hidden = !creating || !projectWritable;
  };
  setSelect.addEventListener("change", syncCreating);
  syncCreating();

  if (!projectWritable) {
    body.append(v5Notice("info", t("toolChest.fieldSet.viewOnlyLocalHint")));
  }

  const result = await openDlg({
    title: t("toolChest.fieldSet.saveTitle"),
    icon: "save",
    archetype: "form",
    className: "toolchest-fieldset-save-dialog",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.fieldSet.saveButton"), value: "save", primary: true },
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
  const bothHomes = creating && both.input.checked && projectWritable;
  const targetHomes = bothHomes ? (["project", "local"] as const) : [home];
  const setIds = creating ? {} : { [home]: setId };
  const saved = await saveFieldSetTool({
    fieldSetId: fieldSetSelect.value,
    name: nameInput.value.replace(/\s+/g, " ").trim().slice(0, 120),
    homes: [...targetHomes],
    setIds,
    newSetName: creating ? newSetInput.value.trim().slice(0, 80) : undefined,
  });
  if (!saved) {
    toast(t("toolChest.fieldSet.saveFailed"), "warning");
    return false;
  }
  toast(t("toolChest.fieldSet.saved"), "success");
  return true;
}
