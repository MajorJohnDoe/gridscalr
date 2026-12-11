import { normalizeStampPresets } from "../model/stamps";
import { el } from "./dom";
import { t } from "../i18n";

/** Shared building blocks for the Preferences and Project settings dialogs. */

export interface DialogCategory {
  id: string;
  label: string;
  render: () => HTMLElement | HTMLElement[];
}

export interface CategoryLayout {
  body: HTMLElement;
  content: HTMLElement;
  select: (id: string) => void;
  refresh: () => void;
  /** The category currently shown, so a rebuild can stay on the same tab. */
  current: () => string;
}

/** Two-column dialog layout with a category menu, shared by Preferences and Project settings. */
export function categoryLayout(
  ariaLabel: string,
  categories: readonly DialogCategory[],
  initialId?: string,
): CategoryLayout {
  const body = el("div", "dialog-columns");
  const nav = el("nav", "dialog-nav");
  nav.setAttribute("aria-label", ariaLabel);
  const scroll = el("div", "dialog-scroll");
  const content = el("div", "dialog-pane");
  const bar = el("div", "dialog-scrollbar");
  const thumb = el("div", "dialog-scrollbar-thumb");
  bar.append(thumb);
  scroll.append(content, bar);
  body.append(nav, scroll);

  const buttons = new Map<string, HTMLButtonElement>();
  let currentId = initialId ?? categories[0]?.id ?? "";

  /** Paints the always-visible scrollbar beside the content pane. */
  const syncScrollbar = () => {
    const view = content.clientHeight;
    const total = content.scrollHeight;
    const scrollable = total > view + 1;
    scroll.classList.toggle("is-scrollable", scrollable);
    if (!scrollable) return;
    const track = bar.clientHeight;
    const height = Math.max(28, Math.round((view / total) * track));
    const maxTop = Math.max(0, track - height);
    const maxScroll = total - view;
    const top = maxScroll > 0 ? (content.scrollTop / maxScroll) * maxTop : 0;
    thumb.style.height = `${height}px`;
    thumb.style.transform = `translateY(${top}px)`;
  };
  content.addEventListener("scroll", syncScrollbar);
  new ResizeObserver(syncScrollbar).observe(content);

  let drag: { y: number; scrollTop: number } | null = null;
  thumb.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    thumb.setPointerCapture(event.pointerId);
    drag = { y: event.clientY, scrollTop: content.scrollTop };
  });
  thumb.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const track = bar.clientHeight - thumb.offsetHeight;
    const maxScroll = content.scrollHeight - content.clientHeight;
    if (track <= 0) return;
    content.scrollTop = drag.scrollTop + ((event.clientY - drag.y) / track) * maxScroll;
  });
  const endDrag = () => {
    drag = null;
  };
  thumb.addEventListener("pointerup", endDrag);
  thumb.addEventListener("pointercancel", endDrag);
  bar.addEventListener("pointerdown", (event) => {
    if (event.target === thumb) return;
    const rect = bar.getBoundingClientRect();
    const ratio = (event.clientY - rect.top) / rect.height;
    content.scrollTop =
      ratio * (content.scrollHeight - content.clientHeight) - content.clientHeight / 2;
  });

  const select = (id: string) => {
    currentId = id;
    for (const [key, button] of buttons) {
      const selected = key === id;
      button.classList.toggle("is-active", selected);
      if (selected) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    const category = categories.find((entry) => entry.id === id) ?? categories[0];
    const rendered = category ? category.render() : [];
    content.replaceChildren(...(Array.isArray(rendered) ? rendered : [rendered]));
    requestAnimationFrame(syncScrollbar);
  };

  for (const category of categories) {
    const button = el("button", "dialog-tab", category.label);
    button.type = "button";
    button.addEventListener("click", () => select(category.id));
    nav.append(button);
    buttons.set(category.id, button);
  }
  if (currentId) select(currentId);

  return { body, content, select, refresh: () => select(currentId), current: () => currentId };
}

export function section(title: string, note?: string): HTMLElement {
  const wrap = el("section", "settings-section");
  wrap.append(el("h3", "", title));
  if (note) wrap.append(el("p", "settings-note", note));
  return wrap;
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
  const wrap = el("label", "field settings-field");
  wrap.append(el("span", "field-label", label), control);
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
      button.setAttribute("aria-pressed", String(optionValue === value));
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
  const row = el("div", "settings-row");
  row.dataset.settingRow = "";
  row.dataset.searchText = `${title} ${help}`.toLowerCase();
  const text = el("span", "settings-row-text");
  text.append(el("span", "settings-row-title", title), el("span", "settings-row-help", help));
  const controlWrap = el("span", "settings-row-control");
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
      const input = el("input", "input");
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
      const remove = el("button", "icon-btn", "×");
      remove.type = "button";
      remove.title = t("settings.removePreset");
      remove.setAttribute("aria-label", t("settings.removePresetAria", { name: value }));
      remove.addEventListener("click", () => {
        currentValues = currentValues.filter((_entry, entryIndex) => entryIndex !== index);
        onChange(currentValues);
        rebuild();
      });
      row.append(input, remove);
      wrap.append(row);
    });
    const addRow = el("div", "input-row");
    const addInput = el("input", "input");
    addInput.type = "text";
    addInput.placeholder = addLabel;
    addInput.maxLength = 40;
    addInput.setAttribute("aria-label", addLabel);
    const add = el("button", "btn btn-small", t("common.add"));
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
