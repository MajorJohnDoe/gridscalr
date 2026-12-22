import { el, option } from "../../ui/dom";
import { icon } from "../../ui/icons";

/**
 * Small additive V5 dialog control builders for L3/L4 migration: stacks,
 * cards, buttons, fields, checks and tables. Pure DOM assembly; callers own
 * state, validation and persistence. Choices live in `v5Choices`.
 */

let fieldSequence = 0;

export function v5Stack(className = ""): HTMLElement {
  return el("div", `d-stack${className ? ` ${className}` : ""}`);
}

export function v5Card(className = ""): HTMLElement {
  return el("div", `d-card${className ? ` ${className}` : ""}`);
}

export function v5Button(
  label: string,
  variants = "",
  onClick?: (event: MouseEvent) => void,
): HTMLButtonElement {
  const button = el("button", `d-btn${variants ? ` ${variants}` : ""}`, label);
  button.type = "button";
  if (onClick) button.addEventListener("click", onClick);
  return button;
}

export function v5IconButton(
  iconName: string,
  label: string,
  onClick: (event: MouseEvent) => void,
  options: { small?: boolean; disabled?: boolean; className?: string } = {},
): HTMLButtonElement {
  const button = el(
    "button",
    `d-iconbtn${options.small ? " sm" : ""}${options.className ? ` ${options.className}` : ""}`,
  );
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = icon(iconName, options.small ? 14 : 16);
  if (options.disabled) button.disabled = true;
  button.addEventListener("click", onClick);
  return button;
}

export function v5Input(
  type: string,
  value = "",
  options: {
    ariaLabel?: string;
    placeholder?: string;
    maxLength?: number;
    min?: string;
    max?: string;
    step?: string;
  } = {},
): HTMLInputElement {
  const input = el("input", "d-input") as HTMLInputElement;
  input.type = type;
  input.value = value;
  if (options.ariaLabel) input.setAttribute("aria-label", options.ariaLabel);
  if (options.placeholder) input.placeholder = options.placeholder;
  if (options.maxLength) input.maxLength = options.maxLength;
  if (options.min !== undefined) input.min = options.min;
  if (options.max !== undefined) input.max = options.max;
  if (options.step !== undefined) input.step = options.step;
  return input;
}

export function v5Textarea(
  value = "",
  options: { ariaLabel?: string; placeholder?: string; maxLength?: number; rows?: number } = {},
): HTMLTextAreaElement {
  const input = el("textarea", "d-textarea") as HTMLTextAreaElement;
  input.value = value;
  if (options.ariaLabel) input.setAttribute("aria-label", options.ariaLabel);
  if (options.placeholder) input.placeholder = options.placeholder;
  if (options.maxLength) input.maxLength = options.maxLength;
  if (options.rows) input.rows = options.rows;
  return input;
}

export function v5Select(
  options: ReadonlyArray<{ value: string; label: string; disabled?: boolean }>,
  value: string,
  ariaLabel?: string,
): HTMLSelectElement {
  const select = el("select", "d-select") as HTMLSelectElement;
  if (ariaLabel) select.setAttribute("aria-label", ariaLabel);
  for (const entry of options) {
    const node = option(entry.value, entry.label, entry.value === value);
    node.disabled = entry.disabled === true;
    select.append(node);
  }
  select.value = value;
  return select;
}

export function v5Field(
  labelText: string,
  control: HTMLElement,
  options: { hint?: string; className?: string; id?: string } = {},
): HTMLElement {
  const wrap = el("div", `d-field${options.className ? ` ${options.className}` : ""}`);
  const id = options.id ?? control.id ?? `v5-field-${++fieldSequence}`;
  if (control.hasAttribute("aria-label")) {
    // The control already carries its accessible name; avoid a second label
    // mechanism (axe form-field-multiple-labels) while keeping the visible text.
    wrap.append(el("span", "d-label", labelText), control);
  } else {
    const label = el("label", "d-label", labelText);
    control.id = id;
    label.htmlFor = id;
    wrap.append(label, control);
  }
  if (options.hint) wrap.append(el("span", "d-hint", options.hint));
  return wrap;
}

export function v5ErrorSlot(parent: HTMLElement): HTMLParagraphElement {
  const error = el("p", "d-error");
  error.hidden = true;
  parent.append(error);
  return error;
}

export function v5Check(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
  options: {
    help?: string;
    disabled?: boolean;
    title?: string;
    className?: string;
    id?: string;
    name?: string;
    value?: string;
  } = {},
): { element: HTMLLabelElement; input: HTMLInputElement } {
  const row = el("label", `d-check${options.className ? ` ${options.className}` : ""}`);
  const input = el("input") as HTMLInputElement;
  input.type = "checkbox";
  input.checked = checked;
  if (options.id) input.id = options.id;
  if (options.name) input.name = options.name;
  if (options.value) input.value = options.value;
  input.disabled = options.disabled === true;
  if (options.title) input.title = options.title;
  const text = el("span");
  if (options.help) {
    text.append(el("strong", "", label), el("small", "", options.help));
  } else {
    text.textContent = label;
  }
  input.addEventListener("change", () => onChange(input.checked));
  row.append(input, text);
  return { element: row, input };
}

export function v5TableHead(labels: readonly string[]): HTMLTableRowElement {
  const row = el("tr");
  for (const label of labels) {
    const th = el("th", "", label);
    th.scope = "col";
    row.append(th);
  }
  return row;
}
