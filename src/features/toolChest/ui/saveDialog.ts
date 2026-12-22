import { t } from "../../../i18n";
import type { ToolChestTool } from "../../../model/types";
import { resolveSelection } from "../../../model/selection";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { openDlg, v5ChoiceGroup } from "../../dialogHost";
import { toolTypeForItem } from "../model/fromItem";
import { TOOL_TYPE_META } from "../model/tool";
import type { ToolChestSource } from "../model/sourceFilter";
import {
  canonicalizeTokenTemplate,
  localizeTokenTemplate,
  resolveTokenTemplate,
  templateHasTokens,
} from "../model/tokens";
import { isRawSvgTool } from "../model/rawSvgTool";
import { copyToolToSetForHome, saveSelectionAsTool, updateToolFromSelection } from "../tools";
import {
  saveImageSelectionAsTool,
  selectedImageCanBecomeTool,
  updateImageToolFromSelection,
} from "../imageTools";
import {
  saveSvgSelectionAsTool,
  selectedItemIsSvgAsset,
  selectedSvgCanBecomeTool,
  updateSvgToolFromSelection,
} from "../svgTools";
import {
  saveRawSvgSelectionAsTool,
  selectedItemIsRawSvgAsset,
  selectedRawSvgCanBecomeTool,
  updateRawSvgToolFromSelection,
} from "../rawSvgTools";
import { currentTokenValues, setsForHome } from "../state";
import { openSelectionToolSaveDialog } from "./selectionSaveDialog";
import {
  saveToolConfirmLabel,
  saveToolCopyHintKey,
  saveToolDialogTitle,
  saveToolFailedKey,
  saveToolSavedKey,
  saveToolSelectionErrorKey,
  type SaveToolKind,
} from "./toolSaveLabels";
import { tokenInsertRow } from "./tokenInsertRow";

/**
 * Save-from-selection, update-from-selection and add-to-set dialogs. The
 * dialogs collect name/set/mode/home and an optional canonical token
 * template; the writes go through the controller (`tools.ts`), so the
 * dialog never touches the store directly.
 */

export async function openSaveToolDialog(): Promise<boolean> {
  if (store.ui.selection.length > 1) return openSelectionToolSaveDialog();
  const project = store.project;
  const selection = store.primarySelection;
  if (store.readOnly) {
    toast(t("viewOnly.disabled"), "warning");
    return false;
  }
  if (!project || !selection) {
    toast(t("toolChest.noSelection"), "warning");
    return false;
  }
  const resolved = resolveSelection(project, [selection]);
  const item = resolved[0]?.item;
  if (!item) {
    toast(t("toolChest.noSelection"), "warning");
    return false;
  }
  const baseType = toolTypeForItem(item);
  const normalizedSvg = selectedSvgCanBecomeTool();
  const rawSvgSelected = selectedRawSvgCanBecomeTool();
  const rawSvgAssetPresent = selectedItemIsRawSvgAsset();
  const type = baseType === "image" && (normalizedSvg || rawSvgSelected) ? "svg" : baseType;
  const saveKind: SaveToolKind =
    type === "svg"
      ? rawSvgSelected && !normalizedSvg
        ? "rawSvg"
        : "svg"
      : type === "image"
        ? "image"
        : "other";
  if (!type) {
    toast(t("toolChest.unsupportedItem"), "warning");
    return false;
  }
  if (type === "image" && !selectedImageCanBecomeTool()) {
    toast(t(saveToolSelectionErrorKey(selectedItemIsSvgAsset(), rawSvgAssetPresent)), "warning");
    return false;
  }

  const body = el("div", "d-stack toolchest-save-dialog");
  const summaryRow = el("div", "d-card d-card-pad toolchest-save-summary");
  summaryRow.append(
    el(
      "span",
      "d-pill is-accent toolchest-badge toolchest-badge-type toolchest-save-type",
      t(TOOL_TYPE_META[type].labelKey),
    ),
    el("p", "d-lead", t("toolChest.saveToolSubtitle")),
  );
  body.append(summaryRow);

  const nameField = el("label", "d-field");
  nameField.append(el("span", "d-label", t("toolChest.toolName")));
  const nameInput = el("input", "d-input");
  nameInput.type = "text";
  nameInput.value = (item.label ?? item.text ?? "").trim().slice(0, 120);
  nameInput.maxLength = 120;
  nameInput.setAttribute("aria-label", t("toolChest.toolName"));
  nameField.append(nameInput);
  body.append(nameField);

  const setSelect = el("select", "d-select");
  setSelect.setAttribute("aria-label", t("toolChest.toolSetLabel"));
  const homes = { project: setsForHome("project"), local: setsForHome("local") };
  for (const home of ["project", "local"] as const) {
    const group = document.createElement("optgroup");
    group.label = t(home === "project" ? "toolChest.groupProject" : "toolChest.groupLocal");
    if (home === "project" && !store.project) {
      group.disabled = true;
    }
    for (const set of homes[home]) {
      const option = document.createElement("option");
      option.value = `${home}:${set.id}`;
      option.textContent = set.name;
      group.append(option);
    }
    setSelect.append(group);
  }
  const newOption = document.createElement("option");
  newOption.value = "__new__";
  newOption.textContent = t("toolChest.toolNewSet");
  setSelect.append(newOption);
  const setField = el("label", "d-field");
  setField.append(el("span", "d-label", t("toolChest.toolSetLabel")), setSelect);
  body.append(setField);

  const newSetField = el("label", "d-field");
  const newSetInput = el("input", "d-input");
  newSetInput.type = "text";
  newSetInput.maxLength = 80;
  newSetInput.placeholder = t("toolChest.newSetName");
  newSetInput.setAttribute("aria-label", t("toolChest.newSetName"));
  newSetField.append(el("span", "d-label", t("toolChest.newSetName")), newSetInput);
  body.append(newSetField);

  let newHome: ToolChestSource = store.project && !store.readOnly ? "project" : "local";
  const homeField = el("div", "d-field");
  homeField.append(el("span", "d-label", t("toolChest.setHome")));
  const homeRow = v5ChoiceGroup<ToolChestSource>(
    "toolchest-save-home",
    [
      {
        value: "project",
        title: t("toolChest.setHomeProject"),
        icon: "folder",
        disabled: !store.project || store.readOnly,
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

  const bothRow = el("label", "d-check toolchest-both-row");
  const bothCheck = el("input");
  bothCheck.type = "checkbox";
  bothCheck.disabled = !store.project || store.readOnly;
  bothRow.append(bothCheck, el("span", "", t("toolChest.bothHomes")));
  bothRow.hidden = !store.project || store.readOnly;
  body.append(bothRow);

  const syncCreating = () => {
    const creating = setSelect.value === "__new__";
    newSetField.hidden = !creating;
    homeField.hidden = !creating;
    bothRow.hidden = !creating || !store.project || store.readOnly;
  };
  setSelect.addEventListener("change", syncCreating);
  syncCreating();

  let mode: "properties" | "copy" =
    type === "measure" || type === "count" || type === "symbol" ? "properties" : "copy";
  if (type === "image" || type === "svg") {
    mode = "copy";
    const copyHintKey = saveToolCopyHintKey(saveKind);
    if (copyHintKey) body.append(el("p", "d-hint", t(copyHintKey)));
  } else {
    const modeField = el("div", "d-field");
    modeField.append(el("span", "d-label", t("toolChest.toolMode")));
    const modeRow = el("div", "d-inline toolchest-mode-row");
    const modeHint = el("p", "d-hint");
    const modeButtons: HTMLButtonElement[] = [];
    const paintMode = () => {
      for (const btn of modeButtons) {
        const selected = btn.dataset.mode === mode;
        btn.classList.toggle("is-selected", selected);
        btn.classList.toggle("is-primary", selected);
        btn.classList.toggle("is-outline", !selected);
        btn.setAttribute("aria-pressed", String(selected));
      }
      modeHint.textContent = t(
        mode === "properties" ? "toolChest.mode.propertiesHint" : "toolChest.mode.copyHint",
      );
    };
    for (const value of ["properties", "copy"] as const) {
      const btn = el("button", "d-btn is-small") as HTMLButtonElement;
      btn.type = "button";
      btn.dataset.mode = value;
      btn.textContent = t(
        value === "properties" ? "toolChest.mode.properties" : "toolChest.mode.copy",
      );
      btn.addEventListener("click", () => {
        mode = value;
        paintMode();
      });
      modeButtons.push(btn);
      modeRow.append(btn);
    }
    paintMode();
    modeField.append(modeRow, modeHint);
    body.append(modeField);
  }

  let templateInput: HTMLTextAreaElement | null = null;
  if (type === "stamp" || type === "text") {
    templateInput = el("textarea", "d-textarea") as HTMLTextAreaElement;
    templateInput.value = localizeTokenTemplate(item.dynamicText?.template ?? item.text ?? "");
    const templateField = el("label", "d-field");
    const templatePreview = el("p", "d-hint toolchest-token-preview");
    const updatePreview = () => {
      if (!templateInput) return;
      const canonical = canonicalizeTokenTemplate(templateInput.value);
      templatePreview.textContent = templateHasTokens(canonical)
        ? t("toolChest.tokenPreview", {
            value: resolveTokenTemplate(canonical, currentTokenValues()),
          })
        : t("toolChest.tokenInsertHint");
    };
    templateInput.addEventListener("input", updatePreview);
    templateField.append(el("span", "d-label", t("toolChest.textTemplate")), templateInput);
    body.append(
      templateField,
      tokenInsertRow(templateInput),
      el("p", "d-hint", t("toolChest.tokenInsertHint")),
      templatePreview,
    );
    updatePreview();
  }

  const result = await openDlg({
    title: saveToolDialogTitle(saveKind),
    icon: "save",
    archetype: "form",
    className: "toolchest-save-dialog-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: saveToolConfirmLabel(saveKind), value: "save", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "save") return null;
      if (!nameInput.value.trim()) return t("dialogs.textRequired");
      if (setSelect.value === "__new__" && !newSetInput.value.trim())
        return t("dialogs.textRequired");
      return null;
    },
  });
  if (result !== "save") return false;

  const creating = setSelect.value === "__new__";
  const selectedHome: ToolChestSource = setSelect.value.startsWith("project:")
    ? "project"
    : "local";
  const home: ToolChestSource = creating ? newHome : selectedHome;
  const setId = creating ? undefined : setSelect.value.split(":")[1];
  const both = creating && bothCheck.checked;
  const name = nameInput.value.replace(/\s+/g, " ").trim().slice(0, 120);
  const targetHomes = both ? (["project", "local"] as const) : [home];
  const setIds = creating ? {} : { [home]: setId };
  const newSetName = creating ? newSetInput.value.trim() : undefined;
  const saveRequest = { name, homes: [...targetHomes], setIds, newSetName };
  const saved =
    type === "svg"
      ? saveKind === "rawSvg"
        ? await saveRawSvgSelectionAsTool(saveRequest)
        : await saveSvgSelectionAsTool(saveRequest)
      : type === "image"
        ? await saveImageSelectionAsTool(saveRequest)
        : saveSelectionAsTool({
            ...saveRequest,
            mode,
            textTemplate: templateInput
              ? canonicalizeTokenTemplate(templateInput.value)
              : undefined,
          });
  if (saved) {
    toast(t(saveToolSavedKey(saveKind)), "success");
    return true;
  }
  const failedKey = saveToolFailedKey(saveKind);
  if (failedKey) toast(t(failedKey), "warning");
  return false;
}

export async function openUpdateToolDialog(
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): Promise<boolean> {
  const body = el("div", "d-stack");
  body.append(el("p", "d-lead", t("toolChest.updateToolMessage", { name: tool.name })));
  const result = await openDlg({
    title: t("toolChest.updateToolTitle"),
    icon: "refresh",
    archetype: "form",
    className: "toolchest-update-tool-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.updateToolFromSelection"), value: "update", primary: true },
    ],
  });
  if (result !== "update") return false;
  const saved =
    tool.type === "svg"
      ? isRawSvgTool(tool)
        ? await updateRawSvgToolFromSelection(home, setId, tool.id)
        : await updateSvgToolFromSelection(home, setId, tool.id)
      : tool.type === "image"
        ? await updateImageToolFromSelection(home, setId, tool.id)
        : updateToolFromSelection(home, setId, tool.id);
  if (saved) toast(t("toolChest.toolUpdated"), "success");
  return saved;
}

export async function openAddToSetDialog(
  home: ToolChestSource,
  fromSetId: string,
  tool: ToolChestTool,
): Promise<boolean> {
  const targets = setsForHome(home).filter((set) => set.id !== fromSetId);
  if (!targets.length) {
    toast(t("toolChest.dragHint"), "info");
    return false;
  }
  const body = el("div", "d-stack");
  const select = el("select", "d-select");
  select.setAttribute("aria-label", t("toolChest.toolSetLabel"));
  for (const set of targets) {
    const option = document.createElement("option");
    option.value = set.id;
    option.textContent = set.name;
    select.append(option);
  }
  const field = el("label", "d-field");
  field.append(el("span", "d-label", t("toolChest.toolSetLabel")), select);
  body.append(field);
  const result = await openDlg({
    title: t("toolChest.addToSetTitle"),
    icon: "plus",
    archetype: "form",
    className: "toolchest-add-to-set-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.addToSet"), value: "add", primary: true },
    ],
  });
  if (result !== "add") return false;
  return copyToolToSetForHome(home, fromSetId, tool.id, select.value);
}
