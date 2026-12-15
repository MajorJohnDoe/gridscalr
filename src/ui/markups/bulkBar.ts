import { t } from "../../i18n";
import { store } from "../../state/store";
import { el } from "../dom";
import { icon } from "../icons";
import type { PanelActions } from "../panels";

/** The takeoff actions of the Markups selection bulk bar and their elements. */
export interface TakeoffBulkBar {
  element: HTMLElement;
  exclude: HTMLButtonElement;
  include: HTMLButtonElement;
}

/**
 * Builds the selection bulk actions for the Markups footer row. Living in the
 * existing footer keeps the table viewport height untouched. One click
 * changes the whole selection as one undo step through the PanelActions host.
 */
export function takeoffBulkBar(actions: PanelActions): TakeoffBulkBar {
  const bar = el("span", "markups-bulk-actions");

  const exclude = el("button", "btn btn-small btn-ghost markups-exclude-takeoff");
  exclude.type = "button";
  exclude.innerHTML = `${icon("calculatorOff", 13)}<span>${t("markups.excludeFromTakeoff")}</span>`;
  exclude.title = t("markups.excludeFromTakeoffTitle");
  exclude.addEventListener("click", () => actions.setSelectionTakeoffExcluded(true));

  const include = el("button", "btn btn-small btn-ghost markups-include-takeoff");
  include.type = "button";
  include.innerHTML = `${icon("calculator", 13)}<span>${t("markups.includeInTakeoff")}</span>`;
  include.title = t("markups.includeInTakeoffTitle");
  include.addEventListener("click", () => actions.setSelectionTakeoffExcluded(false));

  bar.append(exclude, include);
  const result = { element: bar, exclude, include };
  updateTakeoffBulkBar(result);
  return result;
}

/**
 * Disabled only with no selection (or in a view-only session), following the
 * panel's collapse/expand idiom, so a hidden-only selection still reaches the
 * action and gets the explanatory result toast instead of a dead button.
 */
export function updateTakeoffBulkBar(bar: TakeoffBulkBar): void {
  const disabled = store.readOnly || store.ui.selection.length === 0;
  bar.exclude.disabled = disabled;
  bar.include.disabled = disabled;
}
