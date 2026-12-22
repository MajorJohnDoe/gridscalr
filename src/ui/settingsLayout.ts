import { el } from "./dom";
import { icon } from "./icons";

/**
 * V5 building blocks for the settings-family dialogs (Preferences, Project
 * settings, Takeoff settings). These compose the shared L1 `.dlg` primitives
 * without changing the legacy `.modal` helpers used by dialogs still waiting
 * for their migration layer.
 */

export function dialogSection(title: string, note?: string): HTMLElement {
  const wrap = el("section", "d-settings-section settings-section");
  wrap.append(el("h3", "d-section-title", title));
  if (note) wrap.append(el("p", "d-settings-desc settings-note", note));
  return wrap;
}

export function dialogCard(): HTMLElement {
  return el("div", "d-card settings-card");
}

export function dialogCardHead(
  label: string,
  iconName?: string,
  trailing?: HTMLElement,
): HTMLElement {
  const head = el("div", "d-card-head");
  if (iconName) {
    const mark = el("span", "d-card-head-icon");
    mark.innerHTML = icon(iconName, 14);
    head.append(mark);
  }
  head.append(el("span", "d-grow", label));
  if (trailing) head.append(trailing);
  return head;
}

export function dialogCardPad(): HTMLElement {
  return el("div", "d-card-pad");
}

export function dialogActions(...children: HTMLElement[]): HTMLElement {
  const wrap = el("div", "d-inline settings-actions");
  wrap.append(...children);
  return wrap;
}

export function dialogNotice(
  content: string | Node,
  kind: "info" | "warn" | "danger" | "success" = "info",
): HTMLElement {
  const notice = el("div", `d-notice${kind === "info" ? "" : ` is-${kind}`}`);
  const iconName = kind === "danger" ? "warning" : kind === "warn" ? "warning" : "info";
  const mark = el("span", "d-notice-icon");
  mark.innerHTML = icon(iconName, 16);
  mark.setAttribute("aria-hidden", "true");
  const body = el("span");
  if (typeof content === "string") body.textContent = content;
  else body.append(content);
  notice.append(mark, body);
  return notice;
}

export function dialogPill(label: string, tone = "neutral"): HTMLElement {
  return el("span", `d-pill${tone === "neutral" ? " is-neutral" : ` is-${tone}`}`, label);
}

export function dialogButton(label: string, variant = ""): HTMLButtonElement {
  const button = el("button", `d-btn${variant ? ` ${variant}` : ""}`, label);
  button.type = "button";
  return button;
}

export function dialogField(label: string, control: HTMLElement, hint?: string): HTMLElement {
  const wrap = el("label", "d-field");
  wrap.append(el("span", "d-label", label), control);
  if (hint) wrap.append(el("span", "d-hint", hint));
  return wrap;
}

export function dialogCheckRow(
  label: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
  options: { help?: string; ariaLabel?: string } = {},
): HTMLElement {
  const row = el("label", "d-row settings-check-row");
  const text = el("span", "d-row-text");
  text.append(el("span", "d-row-title", label));
  if (options.help) text.append(el("span", "d-row-help", options.help));
  const control = el("span", "d-row-control");
  const input = el("input");
  input.type = "checkbox";
  input.checked = checked;
  input.setAttribute("aria-label", options.ariaLabel ?? label);
  input.addEventListener("change", () => onChange(input.checked));
  control.append(input);
  row.append(text, control);
  return row;
}

export function dialogSearch(
  ariaLabel: string,
  placeholder: string,
  value = "",
): { element: HTMLElement; input: HTMLInputElement } {
  const wrap = el("div", "d-search");
  const mark = el("span", "d-search-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("search", 14);
  const input = el("input");
  input.type = "search";
  input.value = value;
  input.placeholder = placeholder;
  input.setAttribute("aria-label", ariaLabel);
  wrap.append(mark, input);
  return { element: wrap, input };
}
