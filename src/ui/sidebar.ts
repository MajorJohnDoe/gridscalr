import { store } from "../state/store";
import { t } from "../i18n";
import { isTauri } from "../io/platform";
import { clear, el } from "./dom";
import { icon } from "./icons";
import { renderLayers } from "./layerList";
import { renderPages, disconnectPageThumbnails, refreshPageStatusBadges } from "./pageList";
import { renderSymbolLibrary } from "./symbolLibrary";
import type { PanelActions } from "./panels";
import { updateStatus } from "./statusBar";
import {
  clearPanelPreferences,
  DEFAULT_PANELS,
  loadPanelPreferences,
  PANEL_LIMITS,
  savePanelPreferences,
} from "./preferences";
import type { ShellRefs } from "./shell";
import { bindToolChestUiHost, renderToolChestPanel } from "../features/toolChest";

export { PANEL_LIMITS };

interface PanelLayout {
  toolRail: HTMLElement;
  railToggle: HTMLButtonElement;
  dock: HTMLElement;
  dockResizer: HTMLElement;
  dockRestore: HTMLButtonElement;
  inspector: HTMLElement;
  inspectorResizer: HTMLElement;
  inspectorRestore: HTMLButtonElement;
}

let layout: PanelLayout | null = null;

function applyPreferences(): void {
  if (!layout) return;
  const prefs = loadPanelPreferences();
  const root = document.documentElement;
  root.style.setProperty("--dock-w", `${prefs.leftWidth}px`);
  root.style.setProperty("--inspector-w", `${prefs.rightWidth}px`);
  layout.dock.classList.toggle("is-collapsed", prefs.leftCollapsed);
  layout.dockResizer.hidden = prefs.leftCollapsed;
  layout.dockRestore.hidden = !prefs.leftCollapsed;
  layout.inspector.classList.toggle("is-collapsed", prefs.rightCollapsed);
  layout.inspectorResizer.hidden = prefs.rightCollapsed;
  layout.inspectorRestore.hidden = !prefs.rightCollapsed;
  layout.dock.setAttribute("aria-hidden", String(prefs.leftCollapsed));
  layout.inspector.setAttribute("aria-hidden", String(prefs.rightCollapsed));
  layout.dock.inert = prefs.leftCollapsed;
  layout.inspector.inert = prefs.rightCollapsed;
  layout.toolRail.classList.toggle("is-expanded", prefs.railExpanded);
  const railLabel = t(prefs.railExpanded ? "shell.collapseToolRail" : "shell.expandToolRail");
  layout.railToggle.innerHTML = icon(prefs.railExpanded ? "chevronsLeft" : "chevronsRight", 15);
  layout.railToggle.title = railLabel;
  layout.railToggle.setAttribute("aria-label", railLabel);
  layout.railToggle.setAttribute("aria-expanded", String(prefs.railExpanded));
}

export function initPanelLayout(next: PanelLayout): void {
  layout = next;
  bindToolChestUiHost({ isSidebarCollapsed, setSidebarCollapsed });
  applyPreferences();
}

export function isSidebarCollapsed(): boolean {
  return layout
    ? layout.dock.classList.contains("is-collapsed")
    : loadPanelPreferences().leftCollapsed;
}

export function isInspectorCollapsed(): boolean {
  return layout
    ? layout.inspector.classList.contains("is-collapsed")
    : loadPanelPreferences().rightCollapsed;
}

export function setSidebarCollapsed(collapsed: boolean): void {
  savePanelPreferences({ leftCollapsed: collapsed });
  applyPreferences();
}

export function toggleSidebar(): void {
  setSidebarCollapsed(!isSidebarCollapsed());
}

export function isToolRailExpanded(): boolean {
  return layout
    ? layout.toolRail.classList.contains("is-expanded")
    : loadPanelPreferences().railExpanded;
}

export function setToolRailExpanded(expanded: boolean): void {
  savePanelPreferences({ railExpanded: expanded });
  applyPreferences();
}

export function toggleToolRail(): void {
  setToolRailExpanded(!isToolRailExpanded());
}

/** Reapplies translated labels after a language change. */
export function relabelPanelLayout(): void {
  applyPreferences();
}

export function setInspectorCollapsed(collapsed: boolean): void {
  savePanelPreferences({ rightCollapsed: collapsed });
  applyPreferences();
}

export function toggleInspector(): void {
  setInspectorCollapsed(!isInspectorCollapsed());
}

export function setPanelWidth(side: "left" | "right", width: number): void {
  if (side === "left") {
    savePanelPreferences({
      leftWidth: Math.max(PANEL_LIMITS.leftMin, Math.min(PANEL_LIMITS.leftMax, width)),
    });
  } else {
    savePanelPreferences({
      rightWidth: Math.max(PANEL_LIMITS.rightMin, Math.min(PANEL_LIMITS.rightMax, width)),
    });
  }
}

export function resetPanelLayout(): void {
  clearPanelPreferences();
  savePanelPreferences({ ...DEFAULT_PANELS });
  applyPreferences();
}

export function renderSidebar(refs: ShellRefs, actions: PanelActions): void {
  bindToolChestUiHost({
    createProjectPackage: store.project && isTauri ? actions.packageProject : undefined,
  });
  disconnectPageThumbnails();
  for (const tab of refs.dockTabs) {
    const active = tab.dataset.tab === store.ui.leftTab;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-pressed", String(active));
  }
  clear(refs.dockBody);
  clear(refs.dockFooter);
  if (!store.project && store.ui.leftTab !== "toolchest") {
    const note = el("div", "empty-note");
    note.innerHTML = icon("folder", 26);
    note.append(el("div", "", t("sidebar.openDrawing")));
    refs.dockBody.append(note);
    return;
  }
  switch (store.ui.leftTab) {
    case "pages":
      renderPages(refs, actions);
      break;
    case "layers":
      renderLayers(refs, actions);
      break;
    case "symbols":
      renderSymbolLibrary(refs, actions);
      break;
    case "toolchest":
      renderToolChestPanel(refs.dockBody);
      break;
  }
}

/**
 * Refresh only the surfaces that read the source-status summary.
 *
 * A source check is not a project change, so it must not run the shell render
 * or emit a store event. The status chip is keyed and only rebuilds when the
 * summary changed; the Pages badges are patched in place.
 */
export function refreshSourceStatusPanels(refs: ShellRefs, actions: PanelActions): void {
  updateStatus(refs, actions);
  if (store.project && store.ui.leftTab === "pages") refreshPageStatusBadges(refs, actions);
}
