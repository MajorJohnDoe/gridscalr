import { t } from "../../i18n";
import { el } from "../dom";

/**
 * Horizontal section tabs for a single selection (issue #512). The tab bar
 * lives in the inspector's sticky region under the layer strip; the two
 * panels hold the former accordion groups regrouped as data and appearance
 * (content only — no model or command change). The active tab is session
 * state kept in this module, like the accordion open state in sections.ts,
 * so a rebuild after an edit does not snap the user back to the first tab.
 * Switching tabs only toggles `hidden` on the already-rendered panels, so
 * every field value and edit behaviour is preserved exactly.
 */
export type InspectorSectionTab = "data" | "appearance";

const activeByGroup = new Map<string, InspectorSectionTab>();

export function activeInspectorSectionTab(groupId: string): InspectorSectionTab {
  return activeByGroup.get(groupId) ?? "data";
}

function setActiveInspectorSectionTab(groupId: string, tab: InspectorSectionTab): void {
  activeByGroup.set(groupId, tab);
}

export interface InspectorSectionTabSpec {
  tab: InspectorSectionTab;
  label: string;
  /** Non-default state text shown as the tab dot's accessible name. */
  stateText?: string;
}

function tabButtonId(groupId: string, tab: InspectorSectionTab): string {
  return `inspector-section-tab-${groupId}-${tab}`;
}

function panelId(groupId: string, tab: InspectorSectionTab): string {
  return `inspector-section-${groupId}-${tab}`;
}

/** Append one tab panel to `parent` and return it. Only the active tab shows. */
export function appendInspectorTabPanel(
  parent: HTMLElement,
  groupId: string,
  tab: InspectorSectionTab,
): HTMLElement {
  const panel = el("div", "inspector-tab-panel");
  panel.id = panelId(groupId, tab);
  panel.dataset.sectionPanel = tab;
  panel.dataset.sectionTabGroup = groupId;
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", tabButtonId(groupId, tab));
  if (activeInspectorSectionTab(groupId) !== tab) panel.setAttribute("hidden", "");
  parent.append(panel);
  return panel;
}

/**
 * Show one tab's panel inside `root` (the selection container holding both
 * the tab bar and the panels) and remember it for later rebuilds.
 */
export function activateInspectorSectionTab(
  root: HTMLElement,
  groupId: string,
  tab: InspectorSectionTab,
): void {
  setActiveInspectorSectionTab(groupId, tab);
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    `[data-section-tab-group="${groupId}"]`,
  )) {
    const mine = button.dataset.sectionTab === tab;
    button.classList.toggle("is-active", mine);
    button.setAttribute("aria-selected", String(mine));
  }
  for (const panel of root.querySelectorAll<HTMLElement>(
    `[data-section-panel][data-section-tab-group="${groupId}"]`,
  )) {
    panel.toggleAttribute("hidden", panel.dataset.sectionPanel !== tab);
  }
}

/** Append the two-tab bar to `parent` (the sticky region). */
export function appendInspectorSectionTabs(
  parent: HTMLElement,
  groupId: string,
  specs: readonly InspectorSectionTabSpec[],
): HTMLElement {
  const bar = el("div", "inspector-section-tabs");
  bar.dataset.sectionTabs = groupId;
  bar.setAttribute("role", "tablist");
  bar.setAttribute("aria-label", t("inspector.sectionTabsLabel"));
  const active = activeInspectorSectionTab(groupId);
  const buttons: HTMLButtonElement[] = [];
  for (const spec of specs) {
    const isActive = spec.tab === active;
    const button = el("button", `inspector-section-tab${isActive ? " is-active" : ""}`);
    button.type = "button";
    button.dataset.sectionTab = spec.tab;
    button.dataset.sectionTabGroup = groupId;
    button.id = tabButtonId(groupId, spec.tab);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(isActive));
    button.setAttribute("aria-controls", panelId(groupId, spec.tab));
    // A tab switch only reveals already-rendered content, so it stays
    // operable in a view-only session (the same exemption as the #503
    // disclosure heads in inspector.ts).
    button.setAttribute("data-inspector-disclosure", "");
    button.append(el("span", "inspector-section-tab-label", spec.label));
    if (spec.stateText) {
      const dot = el("span", "inspector-section-tab-dot");
      dot.setAttribute("aria-hidden", "true");
      dot.title = spec.stateText;
      button.append(dot);
      button.setAttribute("aria-label", `${spec.label} · ${spec.stateText}`);
      button.title = spec.stateText;
      button.dataset.labelState = spec.stateText;
    }
    button.addEventListener("click", () => {
      const root = bar.closest<HTMLElement>(".selection-section");
      if (root) activateInspectorSectionTab(root, groupId, spec.tab);
    });
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const index = buttons.indexOf(button);
      const next =
        buttons[(index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length];
      if (!next) return;
      event.preventDefault();
      next.focus();
      next.click();
    });
    buttons.push(button);
    bar.append(button);
  }
  parent.append(bar);
  return bar;
}

/**
 * Jump from the selection header's label-state chip to the Appearance tab
 * and flash the label block there (issue #512). Disclosure only: it changes
 * no model state, so it also works in a view-only session.
 */
export function showAppearanceLabelControls(root: HTMLElement): void {
  const groupId = root.querySelector<HTMLElement>("[data-section-tabs]")?.dataset.sectionTabs;
  if (groupId) activateInspectorSectionTab(root, groupId, "appearance");
  const block = root.querySelector<HTMLElement>("[data-inspector-label-block]");
  if (!block) return;
  block.classList.add("is-flashing");
  try {
    block.scrollIntoView({ block: "center" });
  } catch {
    // jsdom and embedded webviews without scrollIntoView still get the flash.
  }
  window.setTimeout(() => block.classList.remove("is-flashing"), 1400);
}
