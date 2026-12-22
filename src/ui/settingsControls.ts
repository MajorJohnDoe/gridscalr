import { normalizeStampPresets } from "../model/stamps";
import { el } from "./dom";
import { icon } from "./icons";
import { t } from "../i18n";
import { dialogSection } from "./settingsLayout";

/** Shared building blocks for the Preferences and Project settings dialogs. */

export function section(title: string, note?: string): HTMLElement {
  return dialogSection(title, note);
}

export function checkRow(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): HTMLElement {
  const row = el("label", "check-row");
  const input = el("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  row.append(input, el("span", "", label));
  return row;
}

export function field(label: string, control: HTMLElement): HTMLElement {
  const wrap = el("label", "settings-field d-field");
  wrap.append(el("span", "d-label", label), control);
  return wrap;
}

export interface SwitchControl {
  element: HTMLButtonElement;
  setChecked: (checked: boolean) => void;
  setDisabled: (disabled: boolean) => void;
}

/** A labelled on/off switch; the pressed state is exposed as `role="switch"`. */
export function switchButton(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
): SwitchControl {
  const button = el("button", "switch");
  button.type = "button";
  button.setAttribute("role", "switch");
  button.setAttribute("aria-label", label);
  const track = el("span", "switch-track");
  button.append(track);
  let current = checked;
  const setChecked = (next: boolean) => {
    current = next;
    button.setAttribute("aria-checked", String(next));
  };
  setChecked(checked);
  button.addEventListener("click", () => {
    if (button.disabled) return;
    setChecked(!current);
    onChange(current);
  });
  return {
    element: button,
    setChecked,
    setDisabled: (disabled) => {
      button.disabled = disabled;
    },
  };
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControl<T extends string> {
  element: HTMLElement;
  setSelected: (value: T) => void;
  setDisabled: (disabled: boolean) => void;
}

/** A row of mutually exclusive choices for the few values a dropdown would hide. */
export function segmentedControl<T extends string>(
  ariaLabel: string,
  options: readonly SegmentedOption<T>[],
  selected: T,
  onChange: (value: T) => void,
): SegmentedControl<T> {
  const wrap = el("div", "segmented");
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", ariaLabel);
  const buttons = new Map<T, HTMLButtonElement>();
  for (const option of options) {
    const button = el("button", "segmented-btn", option.label);
    button.type = "button";
    button.dataset.value = option.value;
    button.setAttribute("aria-pressed", String(option.value === selected));
    button.addEventListener("click", () => {
      if (button.disabled) return;
      setSelected(option.value);
      onChange(option.value);
    });
    buttons.set(option.value, button);
    wrap.append(button);
  }
  const setSelected = (value: T) => {
    for (const [optionValue, button] of buttons) {
      const active = optionValue === value;
      button.setAttribute("aria-pressed", String(active));
      button.classList.toggle("is-active", active);
    }
  };
  setSelected(selected);
  return {
    element: wrap,
    setSelected,
    setDisabled: (disabled) => {
      for (const button of buttons.values()) button.disabled = disabled;
    },
  };
}

/** One searchable setting row: a title, one short help line and its control. */
export function settingRow(title: string, help: string, control: HTMLElement): HTMLElement {
  const row = el("div", "d-row settings-row");
  row.dataset.settingRow = "";
  row.dataset.searchText = `${title} ${help}`.toLowerCase();
  const text = el("span", "d-row-text settings-row-text");
  text.append(
    el("span", "d-row-title settings-row-title", title),
    el("span", "d-row-help settings-row-help", help),
  );
  const controlWrap = el("span", "d-row-control settings-row-control");
  controlWrap.append(control);
  row.append(text, controlWrap);
  return row;
}

/** Marks a whole card searchable by its visible text. */
export function markSearchable(element: HTMLElement, text: string): HTMLElement {
  element.dataset.settingRow = "";
  element.dataset.searchText = text.toLowerCase();
  return element;
}

/**
 * Shows only the setting rows whose text matches the query. A section that
 * holds rows disappears when none of them match; a card marked searchable as
 * a whole is itself the row. Returns how many rows stay visible.
 */
export function filterSettingRows(container: HTMLElement, query: string): number {
  const needle = query.trim().toLowerCase();
  const rows = [...container.querySelectorAll<HTMLElement>("[data-setting-row]")];
  let visible = 0;
  for (const row of rows) {
    const match = !needle || (row.dataset.searchText ?? "").includes(needle);
    row.hidden = !match;
    if (match) visible += 1;
  }
  for (const section of container.querySelectorAll<HTMLElement>(".settings-section")) {
    const inner = [...section.querySelectorAll<HTMLElement>("[data-setting-row]")].filter(
      (row) => row !== section,
    );
    if (inner.length) section.hidden = !inner.some((row) => !row.hidden);
  }
  return visible;
}

/** Editable list used for project and app stamp presets. */
export function presetEditor(
  values: readonly string[],
  onChange: (next: string[]) => void,
  addLabel: string,
): HTMLElement {
  const wrap = el("div", "stamp-preset-editor");
  let currentValues = [...values];
  const rebuild = () => {
    wrap.replaceChildren();
    currentValues.forEach((value, index) => {
      const row = el("div", "stamp-preset-row");
      const input = el("input", "d-input");
      input.type = "text";
      input.value = value;
      input.maxLength = 40;
      input.setAttribute("aria-label", t("settings.stampPresetAria", { index: index + 1 }));
      input.addEventListener("change", () => {
        const next = [...currentValues];
        next[index] = input.value;
        currentValues = normalizeStampPresets(next);
        onChange(currentValues);
      });
      const remove = el("button", "d-iconbtn sm field-preset-remove");
      remove.type = "button";
      remove.title = t("settings.removePreset");
      remove.setAttribute("aria-label", t("settings.removePresetAria", { name: value }));
      remove.innerHTML = icon("trash", 14);
      remove.addEventListener("click", () => {
        currentValues = currentValues.filter((_entry, entryIndex) => entryIndex !== index);
        onChange(currentValues);
        rebuild();
      });
      row.append(input, remove);
      wrap.append(row);
    });
    const addRow = el("div", "input-row stamp-preset-add-row");
    const addInput = el("input", "d-input");
    addInput.type = "text";
    addInput.placeholder = addLabel;
    addInput.maxLength = 40;
    addInput.setAttribute("aria-label", addLabel);
    const add = el("button", "d-btn is-small is-outline", t("common.add"));
    add.type = "button";
    add.addEventListener("click", () => {
      const text = addInput.value.trim();
      if (!text) return;
      currentValues = normalizeStampPresets([...currentValues, text]);
      onChange(currentValues);
      rebuild();
    });
    addInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        add.click();
      }
    });
    addRow.append(addInput, add);
    wrap.append(addRow);
  };
  rebuild();
  return wrap;
}
