import { t } from "../../../i18n";
import { TOOL_SET_COLORS, TOOL_SET_ICONS, DEFAULT_TOOL_SET_ICON } from "../../../model/toolChest";
import type { ToolSet } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { confirmDialog } from "../../../ui/dialogs";
import { store } from "../../../state/store";
import { openDlg, v5ChoiceGroup } from "../../dialogHost";
import type { ToolChestSource } from "../model/sourceFilter";

/**
 * Set editor dialog (new/edit share one V5 form): name, icon picker, optional
 * colour, tags, description and — for a new set — the target home as two
 * choice cards. The dialog only collects values; the controller owns the
 * write so project and local sets follow the same undo/persistence rules.
 */

export interface SetEditorResult {
  name: string;
  icon: string;
  color?: string;
  tags: string[];
  description?: string;
  home: ToolChestSource;
}

export interface SetEditorOptions {
  set?: ToolSet;
  home: ToolChestSource;
  /** Home radios are shown only when creating. */
  canChooseHome?: boolean;
  /** False when no writable project is open; the project radio is disabled. */
  projectAvailable?: boolean;
}

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 12);
}

export async function openSetEditorDialog(
  options: SetEditorOptions,
): Promise<SetEditorResult | null> {
  const editing = options.set;
  const projectAvailable = options.projectAvailable ?? (Boolean(store.project) && !store.readOnly);
  let iconValue = editing?.icon ?? DEFAULT_TOOL_SET_ICON;
  let colorValue = editing?.color ?? "";
  let home: ToolChestSource =
    options.home === "project" && !projectAvailable ? "local" : options.home;

  const body = el("div", "d-stack toolchest-set-editor");
  const nameField = el("label", "d-field");
  const nameInput = el("input", "d-input");
  nameInput.type = "text";
  nameInput.value = editing?.name ?? "";
  nameInput.maxLength = 80;
  nameInput.placeholder = t("toolChest.setName");
  nameInput.setAttribute("aria-label", t("toolChest.setName"));
  nameField.append(el("span", "d-label", t("toolChest.setName")), nameInput);

  const iconField = el("div", "d-field");
  iconField.append(el("span", "d-label", t("toolChest.setIcon")));
  const iconGrid = el("div", "d-icon-picker toolchest-icon-picker");
  iconGrid.setAttribute("role", "radiogroup");
  iconGrid.setAttribute("aria-label", t("toolChest.setIcon"));
  const iconButtons: HTMLButtonElement[] = [];
  for (const iconId of TOOL_SET_ICONS) {
    const btn = el("button", "d-icon-option toolchest-icon-option") as HTMLButtonElement;
    btn.type = "button";
    const iconLabel = t(`toolChest.icon.${iconId}` as never);
    btn.innerHTML = icon(iconId, 18);
    btn.title = iconLabel;
    btn.setAttribute("aria-label", iconLabel);
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(iconId === iconValue));
    btn.classList.toggle("is-selected", iconId === iconValue);
    btn.addEventListener("click", () => {
      iconValue = iconId;
      for (const other of iconButtons) {
        const selected = other === btn;
        other.classList.toggle("is-selected", selected);
        other.setAttribute("aria-checked", String(selected));
      }
    });
    iconButtons.push(btn);
    iconGrid.append(btn);
  }
  iconField.append(iconGrid);

  const colorField = el("label", "d-field");
  const colorSelect = el("select", "d-select");
  colorSelect.setAttribute("aria-label", t("toolChest.setColor"));
  const noneOption = document.createElement("option");
  noneOption.value = "";
  noneOption.textContent = t("toolChest.setColorNone");
  colorSelect.append(noneOption);
  for (const color of TOOL_SET_COLORS) {
    const option = document.createElement("option");
    option.value = color;
    option.textContent = color;
    option.selected = color === colorValue;
    colorSelect.append(option);
  }
  colorSelect.addEventListener("change", () => {
    colorValue = colorSelect.value;
  });
  colorField.append(el("span", "d-label", t("toolChest.setColor")), colorSelect);

  const tagsInput = el("input", "d-input");
  tagsInput.type = "text";
  tagsInput.value = (editing?.tags ?? []).join(", ");
  tagsInput.setAttribute("aria-label", t("toolChest.setTags"));
  const tagsField = el("label", "d-field");
  tagsField.append(el("span", "d-label", t("toolChest.setTags")), tagsInput);

  const descriptionInput = el("textarea", "d-textarea");
  descriptionInput.value = editing?.description ?? "";
  descriptionInput.maxLength = 500;
  descriptionInput.setAttribute("aria-label", t("toolChest.setDescription"));
  const descriptionField = el("label", "d-field");
  descriptionField.append(el("span", "d-label", t("toolChest.setDescription")), descriptionInput);

  body.append(nameField, iconField, colorField, tagsField, descriptionField);

  if (!editing && options.canChooseHome) {
    const homeField = el("div", "d-field");
    homeField.append(el("span", "d-label", t("toolChest.setHome")));
    const homeGroup = v5ChoiceGroup<ToolChestSource>(
      "toolchest-set-home",
      [
        {
          value: "project",
          title: t("toolChest.setHomeProject"),
          icon: "folder",
          disabled: !projectAvailable,
        },
        { value: "local", title: t("toolChest.setHomeLocal"), icon: "monitor" },
      ],
      home,
      (value) => {
        home = value;
      },
      {
        ariaLabel: t("toolChest.setHome"),
        className: "d-choice-grid toolchest-home-row",
      },
    );
    homeField.append(homeGroup.element);
    if (!projectAvailable) {
      const hint = el("p", "d-hint", t("toolChest.setHomeProjectUnavailable"));
      hint.dataset.setHomeHint = "";
      homeField.append(hint);
    }
    body.append(homeField);
  }

  const result = await openDlg({
    title: t(editing ? "toolChest.setEditTitle" : "toolChest.setNewTitle"),
    icon: "toolbox",
    archetype: "form",
    className: "toolchest-set-editor-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      {
        label: t(editing ? "toolChest.setSave" : "toolChest.setCreate"),
        value: "save",
        primary: true,
      },
    ],
    onValidate: (value) =>
      value === "save" && !nameInput.value.trim() ? t("dialogs.textRequired") : null,
    onMount: () => nameInput.focus(),
  });
  if (result !== "save") return null;
  return {
    name: nameInput.value.replace(/\s+/g, " ").trim().slice(0, 80),
    icon: iconValue,
    ...(colorValue ? { color: colorValue } : {}),
    tags: parseTags(tagsInput.value),
    ...(descriptionInput.value.trim() ? { description: descriptionInput.value.trim() } : {}),
    home,
  };
}

/** Owner-scoped delete confirmation naming owner, tool count and images. */
export async function confirmDeleteSet(set: ToolSet, ownerLabel: string): Promise<boolean> {
  return confirmDialog(
    t("toolChest.setDeleteTitle"),
    t("toolChest.setDeleteMessage", {
      name: set.name,
      owner: ownerLabel,
      count: set.tools.length,
      images: set.tools.filter((tool) => tool.type === "image" || tool.type === "svg").length,
    }),
    t("toolChest.setDelete"),
    {
      danger: true,
      subtitle: t("dialogs.confirmSubtitle", { name: set.name, context: ownerLabel }),
    },
  );
}
