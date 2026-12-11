import { el } from "../dom";
import { icon } from "./../icons";

/**
 * Monochrome eye/lock affordances (issue #503 icon rule): one neutral colour
 * in every state (`currentColor` from `icons.ts`); state is carried by the
 * filled-vs-outline icon form (`eye`/`eyeOff`, `lock`/`unlock`) and a raised
 * background (`is-on`), never by a per-state hue and never by emoji glyphs.
 */
export interface IconToggleOptions {
  /** True when the toggle is in its active state (visible / locked). */
  pressed: boolean;
  iconPressed: string;
  iconReleased: string;
  /** Stable accessible name that says *what* the toggle acts on. */
  label: string;
  title: string;
  disabled?: boolean;
  testId?: string;
  onClick: () => void;
}

export function iconToggle(options: IconToggleOptions): HTMLButtonElement {
  const button = el("button", `inspector-icon-toggle${options.pressed ? " is-on" : ""}`);
  button.type = "button";
  button.setAttribute("aria-pressed", String(options.pressed));
  button.setAttribute("aria-label", options.label);
  button.title = options.title;
  button.disabled = Boolean(options.disabled);
  if (options.testId) button.dataset.toggle = options.testId;
  button.innerHTML = icon(options.pressed ? options.iconPressed : options.iconReleased, 16);
  button.addEventListener("click", options.onClick);
  return button;
}
