import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { nextDlgNavIndex, type DlgNavMode } from "./v5Model";

/**
 * Shared V5 dialog navigation: top tabs, side category rail or Help chapter
 * rail. Implements the WAI-ARIA tablist pattern with one visible panel,
 * arrow/Home/End keyboard switching and roving tabindex (issue #649).
 */

export interface DlgSection {
  id: string;
  label: string;
  panel: HTMLElement;
  icon?: string;
  count?: string;
}

export interface DlgNavigationOptions {
  mode: DlgNavMode;
  label: string;
  /** Optional uppercase group label above a side category rail. */
  sideLabel?: string;
  sections: readonly DlgSection[];
  initialId?: string;
  /** Called whenever a section becomes active, including the initial one. */
  onSelect?: (id: string) => void;
}

export interface DlgNavigation {
  /** Top tabs row for `tabs` mode; null for side rail and Help chapter layouts. */
  tabs: HTMLElement | null;
  /** Body content: a panel wrapper (tabs) or the two-column layout container. */
  content: HTMLElement;
  select: (id: string) => void;
  current: () => string;
  /** Updates one section's count pill from live project data. */
  setCount: (id: string, count: string) => void;
}

interface NavItem {
  id: string;
  button: HTMLButtonElement;
  panel: HTMLElement;
}

let navigationSequence = 0;

function addIcon(button: HTMLElement, name: string, size: number): void {
  button.insertAdjacentHTML("beforeend", icon(name, size));
}

function buildButton(mode: DlgNavMode): HTMLButtonElement {
  const button = el("button");
  button.type = "button";
  button.setAttribute("role", "tab");
  button.setAttribute("aria-selected", "false");
  button.tabIndex = -1;
  if (mode === "tabs") button.className = "dlg-tab";
  else if (mode === "side") button.className = "d-cat";
  return button;
}

function addLabel(button: HTMLButtonElement, section: DlgSection, size: number): void {
  if (section.icon) addIcon(button, section.icon, size);
  button.append(document.createTextNode(section.label));
  if (section.count) button.append(el("span", "dlg-count", section.count));
}

export function createDlgNavigation(options: DlgNavigationOptions): DlgNavigation {
  navigationSequence += 1;
  const prefix = `dlg-nav-${navigationSequence}`;
  const { mode, sections } = options;
  const navigation =
    mode === "tabs"
      ? el("div", "dlg-tabs")
      : mode === "side"
        ? el("nav", "d-side-nav")
        : el("nav", "d-help-toc");
  navigation.setAttribute("role", "tablist");
  navigation.setAttribute("aria-label", options.label);
  if (mode !== "tabs") navigation.setAttribute("aria-orientation", "vertical");

  const panels =
    mode === "tabs"
      ? el("div", "dlg-panels")
      : mode === "side"
        ? el("div", "d-cat-panels")
        : el("div", "d-help-panels");
  const items: NavItem[] = [];

  sections.forEach((section, index) => {
    const buttonId = `${prefix}-tab-${index}`;
    const panelId = `${prefix}-panel-${index}`;
    const button = buildButton(mode);
    button.id = buttonId;
    button.dataset.section = section.id;
    button.setAttribute("aria-controls", panelId);
    addLabel(button, section, mode === "tabs" ? 14 : 16);

    const panel = section.panel;
    panel.id = panelId;
    panel.classList.add(mode === "tabs" ? "dlg-panel" : "d-pane");
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", buttonId);
    panel.tabIndex = 0;
    panel.hidden = true;
    panels.append(panel);
    navigation.append(button);
    items.push({ id: section.id, button, panel });
  });

  const activate = (item: NavItem | undefined, moveFocus: boolean): void => {
    if (!item) return;
    for (const entry of items) {
      const active = entry === item;
      entry.button.classList.toggle("is-active", active);
      entry.button.setAttribute("aria-selected", String(active));
      entry.button.tabIndex = active ? 0 : -1;
      entry.panel.hidden = !active;
    }
    options.onSelect?.(item.id);
    if (moveFocus) item.button.focus();
  };

  navigation.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[role="tab"]');
    if (!button || !navigation.contains(button)) return;
    activate(
      items.find((entry) => entry.button === button),
      false,
    );
  });

  navigation.addEventListener("keydown", (event) => {
    const active = document.activeElement;
    const index = items.findIndex((entry) => entry.button === active);
    if (index < 0) return;
    const orientation = mode === "tabs" ? "horizontal" : "vertical";
    const next = nextDlgNavIndex(index, items.length, event.key, orientation);
    if (next === null) return;
    event.preventDefault();
    activate(items[next], true);
  });

  const initial = items.find((entry) => entry.id === options.initialId) ?? items[0];
  activate(initial, false);

  const content =
    mode === "tabs" ? panels : el("div", mode === "side" ? "d-cat-layout" : "d-help-layout");
  if (mode === "side") {
    const rail = el("div", "d-side-rail");
    if (options.sideLabel) rail.append(el("div", "d-side-label", options.sideLabel));
    rail.append(navigation);
    content.append(rail, panels);
  } else if (mode !== "tabs") {
    content.append(navigation, panels);
  }

  const setCount = (id: string, count: string): void => {
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    let badge = item.button.querySelector<HTMLElement>(".dlg-count");
    if (!badge) {
      badge = el("span", "dlg-count");
      item.button.append(badge);
    }
    badge.textContent = count;
  };

  return {
    tabs: mode === "tabs" ? navigation : null,
    content,
    select: (id: string) =>
      activate(
        items.find((entry) => entry.id === id),
        false,
      ),
    current: () =>
      items.find((entry) => entry.button.getAttribute("aria-selected") === "true")?.id ?? "",
    setCount,
  };
}
