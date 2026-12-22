import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";

/**
 * Small additive V5 choice builders for L3/L4 migration: choice/radio cards,
 * segmented controls, search, notices, pills and empty states. Pure DOM
 * assembly; callers own state, validation and persistence.
 */

export interface V5ChoiceOption<T extends string> {
  value: T;
  title: string;
  note?: string;
  icon?: string;
  badge?: string;
  disabled?: boolean;
}

export interface V5ChoiceGroup<T extends string> {
  element: HTMLElement;
  inputs: Map<T, HTMLInputElement>;
  value: () => T;
  setValue: (value: T) => void;
  setDisabled: (value: T, disabled: boolean) => void;
}

export function v5ChoiceGroup<T extends string>(
  name: string,
  options: readonly V5ChoiceOption<T>[],
  selected: T,
  onChange: (value: T) => void,
  config: { ariaLabel?: string; className?: string; row?: boolean } = {},
): V5ChoiceGroup<T> {
  const wrap = el("div", config.className ?? (config.row ? "d-radio-group" : "d-choice-grid"));
  if (config.ariaLabel) {
    wrap.setAttribute("role", "radiogroup");
    wrap.setAttribute("aria-label", config.ariaLabel);
  }
  const inputs = new Map<T, HTMLInputElement>();
  const labels = new Map<T, HTMLLabelElement>();
  let current = selected;
  const paint = (value: T) => {
    current = value;
    for (const [entryValue, input] of inputs) {
      const active = entryValue === value;
      input.checked = active;
      labels.get(entryValue)?.classList.toggle("is-selected", active);
    }
  };
  for (const entry of options) {
    const label = el("label", config.row ? "d-radio-row" : "d-choice");
    const input = el("input", "d-sr") as HTMLInputElement;
    input.type = "radio";
    input.name = name;
    input.value = entry.value;
    input.checked = entry.value === selected;
    input.disabled = entry.disabled === true;
    input.addEventListener("change", () => {
      if (!input.checked) return;
      paint(entry.value);
      onChange(entry.value);
    });
    if (entry.icon) {
      const tile = el("span", "d-choice-icon");
      tile.innerHTML = icon(entry.icon, 16);
      tile.setAttribute("aria-hidden", "true");
      label.append(input, tile);
    } else {
      label.append(input, el("span", "d-radio-dot"));
    }
    const text = el("span", "d-grow");
    text.append(el("strong", "", entry.title));
    if (entry.note) text.append(el("small", "", entry.note));
    label.append(text);
    if (entry.badge) label.append(el("span", "d-pill is-neutral", entry.badge));
    if (entry.disabled) label.classList.add("is-disabled");
    if (entry.value === selected) label.classList.add("is-selected");
    labels.set(entry.value, label);
    inputs.set(entry.value, input);
    wrap.append(label);
  }
  return {
    element: wrap,
    inputs,
    value: () => current,
    setValue: paint,
    setDisabled: (value, disabled) => {
      const input = inputs.get(value);
      if (input) input.disabled = disabled;
      labels.get(value)?.classList.toggle("is-disabled", disabled);
    },
  };
}

export interface V5Segmented<T extends string> {
  element: HTMLElement;
  buttons: Map<T, HTMLButtonElement>;
  value: () => T;
  setValue: (value: T) => void;
}

export function v5Segmented<T extends string>(
  ariaLabel: string,
  options: readonly { value: T; label: string }[],
  selected: T,
  onChange: (value: T) => void,
): V5Segmented<T> {
  const wrap = el("div", "d-seg");
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", ariaLabel);
  const buttons = new Map<T, HTMLButtonElement>();
  let current = selected;
  const paint = (value: T) => {
    current = value;
    for (const [entryValue, button] of buttons) {
      const active = entryValue === value;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  };
  for (const entry of options) {
    const button = el("button", "d-seg-btn", entry.label);
    button.type = "button";
    button.addEventListener("click", () => {
      if (button.disabled) return;
      paint(entry.value);
      onChange(entry.value);
    });
    buttons.set(entry.value, button);
    wrap.append(button);
  }
  paint(selected);
  return { element: wrap, buttons, value: () => current, setValue: paint };
}

export function v5Search(
  ariaLabel: string,
  placeholder: string,
  onInput?: (value: string) => void,
  value = "",
): { element: HTMLElement; input: HTMLInputElement } {
  const wrap = el("div", "d-search");
  const mark = el("span", "d-search-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("search", 14);
  const input = el("input") as HTMLInputElement;
  input.type = "search";
  input.value = value;
  input.placeholder = placeholder;
  input.setAttribute("aria-label", ariaLabel);
  if (onInput) input.addEventListener("input", () => onInput(input.value));
  wrap.append(mark, input);
  return { element: wrap, input };
}

export function v5Notice(
  kind: "info" | "warn" | "danger" | "success",
  content: string | HTMLElement,
  className = "",
): HTMLElement {
  const notice = el(
    "div",
    `d-notice${kind === "info" ? "" : ` is-${kind}`}${className ? ` ${className}` : ""}`,
  );
  const iconName =
    kind === "success" ? "check" : kind === "danger" || kind === "warn" ? "warning" : "info";
  const mark = el("span");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(iconName, 16);
  notice.append(mark, typeof content === "string" ? el("span", "", content) : content);
  return notice;
}

export function v5Pill(
  text: string,
  kind: "accent" | "warn" | "danger" | "success" | "local" | "neutral" | "" = "",
): HTMLSpanElement {
  return el("span", `d-pill${kind ? ` is-${kind}` : ""}`, text);
}

export function v5Tag(text: string): HTMLSpanElement {
  return el("span", "d-tag", text);
}

export function v5Empty(
  iconName: string,
  title: string,
  hint?: string,
  actions?: readonly HTMLElement[],
): HTMLElement {
  const empty = el("div", "d-empty");
  const mark = el("span", "d-empty-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(iconName, 20);
  empty.append(mark, el("strong", "", title));
  if (hint) empty.append(el("span", "", hint));
  if (actions?.length) {
    const row = el("div", "d-inline d-mt6");
    row.append(...actions);
    empty.append(row);
  }
  return empty;
}
