import { t } from "../../../i18n";
import type { ToolChestTool } from "../../../model/types";
import { resolveSelection } from "../../../model/selection";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { showModal } from "../../../ui/dialogs";
import { toast } from "../../../ui/toast";
import { toolTypeForItem } from "../model/fromItem";
import { TOOL_TYPE_META } from "../model/tool";
import type { ToolChestSource } from "../model/sourceFilter";
import {
  canonicalizeTokenTemplate,
  localizeTokenTemplate,
  localizedTokenName,
  resolveTokenTemplate,
  templateHasTokens,
} from "../model/tokens";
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
import { currentTokenValues, setsForHome } from "../state";
import { openSelectionToolSaveDialog } from "./selectionSaveDialog";

/**
 * Save-from-selection, update-from-selection and add-to-set dialogs. The
 * dialogs collect name/set/mode/home and an optional canonical token
 * template; the writes go through the controller (`tools.ts`), so the
 * dialog never touches the store directly.
 */

function tokenInsertRow(target: HTMLTextAreaElement): HTMLElement {
  const row = el("div", "toolchest-token-row");
  for (const key of ["user", "date", "time"] as const) {
    const btn = el("button", "btn btn-small btn-ghost") as HTMLButtonElement;
    btn.type = "button";
    btn.textContent = `${t(`toolChest.token.insert${key[0].toUpperCase()}${key.slice(1)}` as never)} ${localizedTokenName(key)}`;
    btn.addEventListener("click", () => {
      target.value = `${target.value}${localizedTokenName(key)}`;
      target.focus();
    });
    row.append(btn);
  }
  return row;
}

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
  const type = baseType === "image" && selectedSvgCanBecomeTool() ? "svg" : baseType;
  if (!type) {
    toast(t("toolChest.unsupportedItem"), "warning");
    return false;
  }
  if (type === "image" && !selectedImageCanBecomeTool()) {
    toast(
      t(selectedItemIsSvgAsset() ? "toolChest.svg.invalid" : "toolChest.imageMissing"),
      "warning",
    );
    return false;
  }

  const body = el("div", "form-stack toolchest-save-dialog");
  const typeBadge = el(
    "span",
    "toolchest-badge toolchest-badge-type toolchest-save-type",
    t(TOOL_TYPE_META[type].labelKey),
  );
  const summaryRow = el("div", "toolchest-save-summary");
  summaryRow.append(typeBadge, el("p", "modal-message", t("toolChest.saveToolSubtitle")));
  body.append(summaryRow);

  const nameInput = el("input", "input");
  nameInput.type = "text";
  nameInput.value = (item.label ?? item.text ?? "").trim().slice(0, 120);
  nameInput.maxLength = 120;
  const nameField = el("label", "field");
  nameField.append(el("span", "field-label", t("toolChest.toolName")), nameInput);
  body.append(nameField);

  const setSelect = el("select", "select");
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
  const setField = el("label", "field");
  setField.append(el("span", "field-label", t("toolChest.toolSetLabel")), setSelect);
  body.append(setField);

  const newSetField = el("label", "field");
  const newSetInput = el("input", "input");
  newSetInput.type = "text";
  newSetInput.placeholder = t("toolChest.newSetName");
  newSetField.append(el("span", "field-label", t("toolChest.newSetName")), newSetInput);
  body.append(newSetField);

  let newHome: ToolChestSource = store.project && !store.readOnly ? "project" : "local";
  const homeField = el("div", "field");
  homeField.append(el("span", "field-label", t("toolChest.setHome")));
  const homeRow = el("div", "toolchest-home-row");
  for (const value of ["project", "local"] as const) {
    const label = el("label", "check-row");
    const radio = el("input");
    radio.type = "radio";
    radio.name = "toolchest-save-home";
    radio.value = value;
    radio.checked = value === newHome;
    radio.disabled = value === "project" && (!store.project || store.readOnly);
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
    body.append(
      el(
        "p",
        "settings-note",
        t(type === "svg" ? "toolChest.svg.copyOnlyHint" : "toolChest.image.copyOnlyHint"),
      ),
    );
  } else {
    const modeField = el("div", "field");
    modeField.append(el("span", "field-label", t("toolChest.toolMode")));
    const modeRow = el("div", "toolchest-mode-row");
    const modeHint = el("p", "settings-note");
    const modeButtons: HTMLButtonElement[] = [];
    const paintMode = () => {
      for (const btn of modeButtons) {
        const selected = btn.dataset.mode === mode;
        btn.classList.toggle("is-selected", selected);
        btn.setAttribute("aria-pressed", String(selected));
      }
      modeHint.textContent = t(
        mode === "properties" ? "toolChest.mode.propertiesHint" : "toolChest.mode.copyHint",
      );
    };
    for (const value of ["properties", "copy"] as const) {
      const btn = el("button", "btn btn-small") as HTMLButtonElement;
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
    templateInput = el("textarea", "input") as HTMLTextAreaElement;
    templateInput.value = localizeTokenTemplate(item.dynamicText?.template ?? item.text ?? "");
    const templateField = el("label", "field");
    const templatePreview = el("p", "settings-note toolchest-token-preview");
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
    templateField.append(el("span", "field-label", t("toolChest.textTemplate")), templateInput);
    body.append(
      templateField,
      tokenInsertRow(templateInput),
      el("p", "settings-note", t("toolChest.tokenInsertHint")),
      templatePreview,
    );
    updatePreview();
  }

  const result = await showModal({
    title: t(
      type === "svg"
        ? "toolChest.saveSvgToolTitle"
        : type === "image"
          ? "toolChest.saveImageToolTitle"
          : "toolChest.saveToolTitle",
    ),
    body,
    wide: true,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      {
        label: t(
          type === "svg"
            ? "toolChest.saveSvgAsTool"
            : type === "image"
              ? "toolChest.saveImageAsTool"
              : "toolChest.saveAsTool",
        ),
        value: "save",
        primary: true,
      },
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
  const saved =
    type === "svg"
      ? await saveSvgSelectionAsTool({ name, homes: [...targetHomes], setIds, newSetName })
      : type === "image"
        ? await saveImageSelectionAsTool({ name, homes: [...targetHomes], setIds, newSetName })
        : saveSelectionAsTool({
            name,
            mode,
            homes: [...targetHomes],
            setIds,
            newSetName,
            textTemplate: templateInput
              ? canonicalizeTokenTemplate(templateInput.value)
              : undefined,
          });
  if (saved) {
    toast(
      t(
        type === "svg"
          ? "toolChest.svg.saved"
          : type === "image"
            ? "toolChest.image.saved"
            : "toolChest.saveToolSaved",
      ),
      "success",
    );
    return true;
  }
  if (type === "svg") toast(t("toolChest.svg.saveFailed"), "warning");
  else if (type === "image") toast(t("toolChest.image.saveFailed"), "warning");
  return false;
}

export async function openUpdateToolDialog(
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): Promise<boolean> {
  const body = el("div", "form-stack");
  body.append(el("p", "modal-message", t("toolChest.updateToolMessage", { name: tool.name })));
  const result = await showModal({
    title: t("toolChest.updateToolTitle"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.updateToolFromSelection"), value: "update", primary: true },
    ],
  });
  if (result !== "update") return false;
  const saved =
    tool.type === "svg"
      ? await updateSvgToolFromSelection(home, setId, tool.id)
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
  const body = el("div", "form-stack");
  const select = el("select", "select");
  select.setAttribute("aria-label", t("toolChest.toolSetLabel"));
  for (const set of targets) {
    const option = document.createElement("option");
    option.value = set.id;
    option.textContent = set.name;
    select.append(option);
  }
  const field = el("label", "field");
  field.append(el("span", "field-label", t("toolChest.toolSetLabel")), select);
  body.append(field);
  const result = await showModal({
    title: t("toolChest.addToSetTitle"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.addToSet"), value: "add", primary: true },
    ],
  });
  if (result !== "add") return false;
  return copyToolToSetForHome(home, fromSetId, tool.id, select.value);
}
