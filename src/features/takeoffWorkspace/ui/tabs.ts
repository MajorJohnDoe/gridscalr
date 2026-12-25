import { t, type MessageKey } from "../../../i18n";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { TAKEOFF_WORKSPACE_VIEWS, type TakeoffWorkspaceView } from "../model/navigation";

/** Workspace view tabs: ARIA tablist, roving focus and arrow/Home/End keys. */

export const TAB_LABEL_KEYS: Record<TakeoffWorkspaceView, MessageKey> = {
  schedules: "takeoffWorkspace.tab.schedules",
  order: "takeoffWorkspace.tab.order",
  spaces: "takeoffWorkspace.tab.spaces",
  definitions: "takeoffWorkspace.tab.definitions",
};

export const TAB_ICONS: Record<TakeoffWorkspaceView, string> = {
  schedules: "schedule",
  order: "clipboard",
  spaces: "shapes",
  definitions: "settings",
};

export interface TabsView {
  tabs: HTMLElement;
  buttons: Map<TakeoffWorkspaceView, HTMLButtonElement>;
  counts: Map<TakeoffWorkspaceView, HTMLElement>;
}

export function createTabs(onSelectView: (view: TakeoffWorkspaceView) => void): TabsView {
  const tabs = el("nav", "tws-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", t("takeoffWorkspace.tabsAria"));
  const buttons = new Map<TakeoffWorkspaceView, HTMLButtonElement>();
  const counts = new Map<TakeoffWorkspaceView, HTMLElement>();
  for (const view of TAKEOFF_WORKSPACE_VIEWS) {
    const utility = view === "definitions";
    const button = el("button", `tws-tab${utility ? " is-utility" : ""}`) as HTMLButtonElement;
    button.type = "button";
    button.id = `tws-tab-${view}`;
    button.dataset.twsTab = view;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", `tws-view-${view}`);
    button.setAttribute("aria-selected", "false");
    button.tabIndex = -1;
    button.innerHTML = icon(TAB_ICONS[view], 14);
    button.append(el("span", "", t(TAB_LABEL_KEYS[view])));
    if (view === "schedules" || view === "spaces") {
      const count = el("span", "tws-tab-count");
      count.setAttribute("aria-hidden", "true");
      button.append(count);
      counts.set(view, count);
    }
    button.addEventListener("click", () => onSelectView(view));
    tabs.append(button);
    buttons.set(view, button);
  }
  tabs.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const targetTab = (event.target as Element | null)?.closest<HTMLButtonElement>('[role="tab"]');
    if (!targetTab) return;
    const currentView = targetTab.dataset.twsTab as TakeoffWorkspaceView | undefined;
    const current = currentView ? TAKEOFF_WORKSPACE_VIEWS.indexOf(currentView) : -1;
    if (current < 0) return;
    const count = TAKEOFF_WORKSPACE_VIEWS.length;
    let nextView: TakeoffWorkspaceView | null = null;
    if (event.key === "ArrowRight") nextView = TAKEOFF_WORKSPACE_VIEWS[(current + 1) % count];
    else if (event.key === "ArrowLeft")
      nextView = TAKEOFF_WORKSPACE_VIEWS[(current - 1 + count) % count];
    else if (event.key === "Home") nextView = TAKEOFF_WORKSPACE_VIEWS[0];
    else if (event.key === "End") nextView = TAKEOFF_WORKSPACE_VIEWS[count - 1];
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      targetTab.focus({ preventScroll: true });
      onSelectView(currentView!);
      return;
    }
    if (!nextView) return;
    event.preventDefault();
    event.stopPropagation();
    buttons.get(nextView)?.focus({ preventScroll: true });
    onSelectView(nextView);
  });
  return { tabs, buttons, counts };
}
