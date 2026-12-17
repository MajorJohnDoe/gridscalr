import { t } from "../../../i18n";
import { TOOL_SET_COLORS, TOOL_SET_ICONS, DEFAULT_TOOL_SET_ICON } from "../../../model/toolChest";
import type { ToolSet } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { confirmDialog, showModal } from "../../../ui/dialogs";
import { store } from "../../../state/store";
import type { ToolChestSource } from "../model/sourceFilter";

/**
 * Set editor dialog (new/edit share one form): name, icon picker, optional
 * colour, tags, description and — for a new set — the target home. The
 * dialog only collects values; the controller owns the write so project
 * and local sets follow the same undo/persistence rules.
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

  const body = el("div", "form-stack toolchest-set-editor");
  const nameInput = el("input", "input");
  nameInput.type = "text";
  nameInput.value = editing?.name ?? "";
  nameInput.maxLength = 80;
  nameInput.placeholder = t("toolChest.setName");
  const nameField = el("label", "field");
  nameField.append(el("span", "field-label", t("toolChest.setName")), nameInput);

  const iconField = el("div", "field");
  iconField.append(el("span", "field-label", t("toolChest.setIcon")));
  const iconGrid = el("div", "toolchest-icon-picker");
  iconGrid.setAttribute("role", "radiogroup");
  iconGrid.setAttribute("aria-label", t("toolChest.setIcon"));
  const iconButtons: HTMLButtonElement[] = [];
  for (const iconId of TOOL_SET_ICONS) {
    const btn = el("button", "toolchest-icon-option") as HTMLButtonElement;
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

  const colorField = el("label", "field");
  const colorSelect = el("select", "select");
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
  colorField.append(el("span", "field-label", t("toolChest.setColor")), colorSelect);

  const tagsInput = el("input", "input");
  tagsInput.type = "text";
  tagsInput.value = (editing?.tags ?? []).join(", ");
  const tagsField = el("label", "field");
  tagsField.append(el("span", "field-label", t("toolChest.setTags")), tagsInput);

  const descriptionInput = el("textarea", "input");
  descriptionInput.value = editing?.description ?? "";
  descriptionInput.maxLength = 500;
  const descriptionField = el("label", "field");
  descriptionField.append(
    el("span", "field-label", t("toolChest.setDescription")),
    descriptionInput,
  );

  body.append(nameField, iconField, colorField, tagsField, descriptionField);

  if (!editing && options.canChooseHome) {
    const homeField = el("div", "field");
    homeField.append(el("span", "field-label", t("toolChest.setHome")));
    const row = el("div", "toolchest-home-row");
    for (const value of ["project", "local"] as const) {
      const label = el("label", "check-row");
      const radio = el("input");
      radio.type = "radio";
      radio.name = "toolchest-set-home";
      radio.value = value;
      radio.checked = value === home;
      radio.disabled = value === "project" && !projectAvailable;
      radio.addEventListener("change", () => {
        home = value;
      });
      label.append(
        radio,
        el(
          "span",
          "",
          t(value === "project" ? "toolChest.setHomeProject" : "toolChest.setHomeLocal"),
        ),
      );
      row.append(label);
    }
    homeField.append(row);
    if (!projectAvailable) {
      const hint = el("p", "settings-note", t("toolChest.setHomeProjectUnavailable"));
      hint.dataset.setHomeHint = "";
      homeField.append(hint);
    }
    body.append(homeField);
  }

  const result = await showModal({
    title: t(editing ? "toolChest.setEditTitle" : "toolChest.setNewTitle"),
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
    { danger: true },
  );
}
