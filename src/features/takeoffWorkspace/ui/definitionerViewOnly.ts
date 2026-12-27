import { t } from "../../../i18n";

/**
 * Shared view-only gate for the Definitioner center and Fält dynamic rebuilds.
 * Editors stay disabled with the shared reason while navigation, search,
 * filters and help tips remain active. Call after every render/rebuild, not
 * only at mount. Kept controls are never disabled in the first place, so a
 * search input does not lose focus while its dynamic list repaints.
 */

export const DEFINITIONS_CENTER_VIEW_CONTROLS = [
  ".takeoff-object-search input",
  ".takeoff-object-segment button",
  ".takeoff-object-clear-filter",
  ".tws-field-search input",
  ".tws-field-scope",
  ".tws-field-clear-filter",
  ".help-tip-trigger",
] as const;

/** Nyckeltal keeps only help tips active; every other control is gated. */
export const CARDS_CENTER_VIEW_CONTROLS = [".help-tip-trigger", ".tws-cards-open-spaces"] as const;

export function applyDefinitionerViewOnly(
  root: HTMLElement,
  reasonId: string | undefined,
  keepSelectors: readonly string[],
): void {
  root.classList.toggle("is-view-only", Boolean(reasonId));
  if (!reasonId) return;
  const reason = t("viewOnly.disabled");
  const keep = keepSelectors.join(", ");
  const controls = root.querySelectorAll<
    HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea, button");
  for (const control of controls) {
    if (keep && control.matches(keep)) {
      control.disabled = false;
      control.removeAttribute("aria-describedby");
      if (control.title === reason) control.removeAttribute("title");
      continue;
    }
    control.disabled = true;
    if (!control.title) control.title = reason;
    control.setAttribute("aria-describedby", reasonId);
  }
  const heading = root.querySelector<HTMLElement>("h2, h3, h4");
  if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1;
}
