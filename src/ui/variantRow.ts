import { el } from "./dom";
import { icon } from "./icons";

export interface VariantRowOptions {
  label: string;
  /** A short second line; the measurement shape rows omit it to stay narrow. */
  description?: string;
  iconName?: string;
  /**
   * A caller-owned leading element (for example a stamp status dot) shown
   * where the icon would sit. Mutually exclusive with `iconName` in practice:
   * the stamp presets have a coloured dot instead of a tool icon (#513).
   */
  leading?: HTMLElement;
  selected: boolean;
  /**
   * A menu uses `menuitemradio`; a settings panel uses `radio` inside a
   * `radiogroup`.
   */
  role?: "menuitemradio" | "radio";
  /** Roving tab stop for a radiogroup: the selected row is `0`, others `-1`. */
  tabindex?: number;
  container?: HTMLElement;
  onSelect: () => void;
}

/**
 * One icon + label row shared by the tool flyouts and the measurement settings
 * panel, so the marked-row affordance and its styles exist once. The check
 * sits on the right of the selected row (#513 uniform flyout template); the
 * reserved check slot keeps every row's text aligned whether selected or not.
 */
export function variantRow(container: HTMLElement, options: VariantRowOptions): HTMLButtonElement {
  const button = el("button", `tool-variant-row${options.selected ? " is-selected" : ""}`);
  button.type = "button";
  button.setAttribute("role", options.role ?? "menuitemradio");
  button.setAttribute("aria-checked", String(options.selected));
  if (options.tabindex !== undefined) button.tabIndex = options.tabindex;
  const mark = el("span", "tool-variant-check");
  if (options.selected) mark.innerHTML = icon("check", 11);
  const text = el("span", "tool-variant-text");
  text.append(el("span", "tool-variant-label", options.label));
  if (options.description !== undefined) {
    text.append(el("span", "tool-variant-description", options.description));
  }
  if (options.leading) {
    button.append(options.leading, text, mark);
  } else {
    const iconWrap = el("span", "tool-variant-icon");
    iconWrap.innerHTML = icon(options.iconName ?? "", 15);
    button.append(iconWrap, text, mark);
  }
  button.addEventListener("click", options.onSelect);
  (options.container ?? container).append(button);
  return button;
}
