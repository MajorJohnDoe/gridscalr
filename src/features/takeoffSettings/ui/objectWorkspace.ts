import { formatNumber } from "../../../model/units";
import type { Project } from "../../../model/types";
import { el } from "../../../ui/dom";
import { t } from "../../../i18n";
import { v5Empty } from "../../dialogHost";
import { helpTip } from "../../helpTip";
import { disableEditingControls } from "../../viewOnly";
import { objectKindCounts, type ObjectKindFilter } from "../model";

/**
 * Workspace-only chrome for the canonical Definitioner · Objekt center:
 * viewbar, toolbar, derived footer and the shared no-results states. Values
 * come from the live project; nothing here is persisted.
 */

export interface ObjectFilterValue {
  search: string;
  kind: ObjectKindFilter;
}

export interface ObjectsSectionOptions {
  /** Workspace mounts the prototype center chrome; dialogs keep their head. */
  mode?: "dialog" | "workspace";
  focusControl?: string;
  /** Reveals a row and clears a blocking filter without opening its editor. */
  revealId?: string;
  /** Session-only search and type filter seeded from the workspace session. */
  filter?: ObjectFilterValue;
  onFilterChange?: (filter: ObjectFilterValue) => void;
  /** Reapplies the workspace view-only gate after dynamic rebuilds. */
  viewOnlyReasonId?: string;
}

export interface ObjectViewbar {
  element: HTMLElement;
  update: (project: Project) => void;
}

export function createObjectViewbar(): ObjectViewbar {
  const element = el("div", "tws-viewbar takeoff-objects-viewbar");
  const title = el("h3", "tws-viewbar-title", t("takeoffSettings.objects.title"));
  title.dataset.objectsHeading = "true";
  title.append(helpTip(t("takeoffSettings.objects.title"), t("takeoffDialog.help.objects")));
  const pill = el("span", "d-pill is-accent", t("takeoffWorkspace.tab.definitions"));
  const meta = el("span", "takeoff-objects-viewbar-meta");
  element.append(title, pill, meta);
  const update = (project: Project) => {
    const objects = objectKindCounts(project).all;
    meta.textContent = t("takeoffSettings.objects.viewbarMeta", {
      objects,
      waste: formatNumber(project.settings.quantity.wastePercent, 1),
      rounding: formatNumber(project.settings.quantity.roundingStep, 2),
    });
  };
  return { element, update };
}

export function createObjectToolbar(
  searchElement: HTMLElement,
  segmentElement: HTMLElement,
  newButton: HTMLButtonElement,
): HTMLElement {
  const toolbar = el("div", "tws-toolbar takeoff-object-toolbar");
  toolbar.append(searchElement, segmentElement, el("span", "tws-toolbar-spacer"), newButton);
  return toolbar;
}

export interface ObjectFooter {
  element: HTMLElement;
  update: (project: Project, visible: number) => void;
}

export function createObjectFooter(): ObjectFooter {
  const element = el("div", "d-table-foot takeoff-object-foot");
  const stats = el("div", "foot-stats");
  const title = el("strong", "", t("takeoffSettings.objects.title"));
  const showing = el("span", "foot-stat");
  const columns = el("span", "foot-stat");
  const standard = el("span", "foot-stat");
  const note = el("span", "foot-note", t("takeoffSettings.objects.footerNote"));
  stats.append(title, showing, columns, standard);
  element.append(stats, note);
  const update = (project: Project, visible: number) => {
    const total = objectKindCounts(project).all;
    showing.textContent = t("takeoffSettings.objects.footerShowing", { visible, total });
    columns.textContent = t("takeoffSettings.objects.footerColumns");
    standard.textContent = t("takeoffSettings.objects.footerStandard", {
      waste: formatNumber(project.settings.quantity.wastePercent, 1),
      rounding: formatNumber(project.settings.quantity.roundingStep, 2),
    });
  };
  return { element, update };
}

export function createObjectEmptyState(options: {
  filtered: boolean;
  onReset: () => void;
}): HTMLElement {
  const action = el(
    "button",
    "d-btn is-primary is-small takeoff-object-clear-filter",
    t("takeoffSettings.objects.clearFilter"),
  ) as HTMLButtonElement;
  action.type = "button";
  action.addEventListener("click", options.onReset);
  const empty = v5Empty(
    options.filtered ? "search" : "layers",
    t(options.filtered ? "takeoffSettings.objects.noResults" : "takeoffSettings.objects.empty"),
    options.filtered ? t("takeoffSettings.objects.filteredEmptyHint") : undefined,
    options.filtered ? [action] : undefined,
  );
  empty.classList.add("takeoff-object-empty");
  empty.dataset.objectEmpty = options.filtered ? "filtered" : "empty";
  return empty;
}

export function createObjectTableEmptyRow(message: string, columns: number): HTMLTableRowElement {
  const row = el("tr", "takeoff-object-empty");
  const cell = el("td", "", message);
  cell.colSpan = columns;
  row.append(cell);
  return row;
}

/**
 * Applies the workspace view-only gate to a dynamically rebuilt container:
 * editors stay disabled with the shared reason while search, type filter,
 * clear-filter and help tips remain usable.
 */
export function applyObjectViewOnly(root: HTMLElement, reasonId: string | undefined): void {
  if (!reasonId) return;
  disableEditingControls(root, true);
  const reason = t("viewOnly.disabled");
  const controls = root.querySelectorAll<
    HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea, button");
  for (const control of controls) {
    if (!control.disabled) continue;
    if (!control.title) control.title = reason;
    control.setAttribute("aria-describedby", reasonId);
  }
  const viewControls = root.querySelectorAll<HTMLElement>(
    ".takeoff-object-search input, .takeoff-object-segment button, .takeoff-object-clear-filter, .help-tip-trigger",
  );
  for (const control of viewControls) {
    (control as HTMLInputElement).disabled = false;
    control.removeAttribute("aria-describedby");
    if (control.title === reason) control.removeAttribute("title");
  }
}
