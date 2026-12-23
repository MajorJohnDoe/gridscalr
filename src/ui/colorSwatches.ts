import { t } from "../i18n";
import { colorInputValue, setColorInput } from "./colorInput";
import { colorWithEyedropper } from "./colorPicker";
import { el } from "./dom";
import { icon } from "./icons";

/**
 * Shared dialog colour controls: a radio-semantic swatch group (so selection is
 * never colour alone) and a labelled native colour picker with eyedropper and a
 * readable normalized hex readout. Colours are data; CSS uses theme tokens.
 */

export interface ColorChoice {
  /** Canonical colour value, or an empty string for the "no colour" choice. */
  value: string;
  /** Localized name announced by the radio and shown when labels are on. */
  label: string;
  /** Renders a slashed swatch instead of a colour fill. */
  none?: boolean;
}

export interface ColorSwatchGroupOptions {
  /** Unique radio input name; use one per dialog row so rows stay independent. */
  name: string;
  ariaLabel: string;
  choices: readonly ColorChoice[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Show the localized colour name beside each swatch. */
  showLabels?: boolean;
  className?: string;
}

export interface ColorSwatchGroup {
  element: HTMLElement;
  /** Checks the matching choice; an unknown value leaves every choice unchecked. */
  setValue(value: string): void;
  focus(): void;
}

export function colorSwatchGroup(options: ColorSwatchGroupOptions): ColorSwatchGroup {
  const root = el(
    "div",
    `d-color-swatches${options.showLabels ? " has-labels" : ""}${options.className ? ` ${options.className}` : ""}`,
  );
  root.setAttribute("role", "radiogroup");
  root.setAttribute("aria-label", options.ariaLabel);
  const inputs = new Map<string, HTMLInputElement>();
  let current: string | null = options.value;

  for (const choice of options.choices) {
    const label = el("label", "d-color-choice");
    if (choice.none) label.classList.add("is-none");
    label.title = choice.label;
    const input = el("input", "d-color-choice-input");
    input.type = "radio";
    input.name = options.name;
    input.value = choice.value;
    input.checked = choice.value === current;
    input.disabled = Boolean(options.disabled);
    input.setAttribute("aria-label", choice.label);
    input.addEventListener("change", () => {
      if (!input.checked) return;
      current = choice.value;
      options.onChange(choice.value);
    });
    const swatch = el("span", "d-color-swatch");
    if (!choice.none) swatch.style.setProperty("--swatch", choice.value);
    const check = el("span", "d-color-check");
    check.innerHTML = icon("check", 12);
    check.setAttribute("aria-hidden", "true");
    swatch.append(check);
    label.append(input, swatch);
    if (options.showLabels) label.append(el("span", "d-color-choice-name", choice.label));
    inputs.set(choice.value, input);
    root.append(label);
  }

  const setValue = (value: string) => {
    current = inputs.has(value) ? value : null;
    for (const [key, input] of inputs) input.checked = key === current;
  };
  const focus = () => {
    const first = options.choices[0];
    const target =
      (current !== null ? inputs.get(current) : undefined) ??
      (first ? inputs.get(first.value) : undefined);
    target?.focus();
  };
  return { element: root, setValue, focus };
}

export interface ColorInputControlOptions {
  /** Visible label text (when shown) and default accessible name. */
  label: string;
  /** Override the input's accessible name; defaults to `label`. */
  ariaLabel?: string;
  value: string;
  fallback: string;
  id?: string;
  onChange?: (color: string) => void;
  showLabel?: boolean;
  className?: string;
  /** Eyedropper tooltip/accessible label; defaults to `label`. */
  pickerLabel?: string;
}

export interface ColorInputControl {
  element: HTMLElement;
  input: HTMLInputElement;
  readout: HTMLOutputElement;
  setValue(value: unknown): string;
}

export function colorInputControl(options: ColorInputControlOptions): ColorInputControl {
  const wrap = el("div", options.className ?? "d-color-field");
  const input = el("input", "color-swatch");
  input.type = "color";
  if (options.id) input.id = options.id;
  const ariaLabel = options.ariaLabel ?? options.label;
  input.setAttribute("aria-label", ariaLabel);
  if (!options.showLabel) input.title = ariaLabel;
  let last = setColorInput(input, options.value, options.fallback);
  const readout = el("output", "d-color-hex", last) as HTMLOutputElement;
  const codeLabel = t("dialogColor.code");
  readout.setAttribute("aria-label", codeLabel);
  readout.title = codeLabel;
  const picker = colorWithEyedropper(input, options.pickerLabel ?? options.label);
  const update = () => {
    const next = colorInputValue(input, options.fallback);
    if (next === last) return;
    last = next;
    readout.textContent = next;
    options.onChange?.(next);
  };
  input.addEventListener("input", update);
  input.addEventListener("change", update);

  const label = options.showLabel ? el("label", "d-label", options.label) : null;
  if (label && options.id) label.htmlFor = options.id;
  if (label) wrap.append(picker, label, readout);
  else wrap.append(picker, readout);

  return {
    element: wrap,
    input,
    readout,
    setValue(value: unknown): string {
      last = setColorInput(input, value, options.fallback);
      readout.textContent = last;
      return last;
    },
  };
}
