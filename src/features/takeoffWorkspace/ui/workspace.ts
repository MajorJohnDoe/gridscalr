import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  TAKEOFF_WORKSPACE_VIEWS,
  isTakeoffPrimaryView,
  type TakeoffWorkspaceView,
} from "../model/navigation";
import { takeoffWorkspaceProjectSummary } from "../model/summary";
import { buildPrimaryPanel } from "./primaryViews";
import { createTabs } from "./tabs";

/**
 * Full-window shell of the takeoff workspace. It owns the app-chrome view
 * layout (header, tabs, primary mount points and a neutral Definitioner
 * placeholder); the controller owns state and navigation.
 */

export interface WorkspaceShellCallbacks {
  onBack: () => void;
  onSelectView: (view: TakeoffWorkspaceView) => void;
  onOpenDefinitions: () => void;
}

export interface WorkspaceRenderState {
  view: TakeoffWorkspaceView;
  focus: "tab" | "none";
}

export interface WorkspaceShell {
  root: HTMLElement;
  render: (state: WorkspaceRenderState) => void;
  updateSummary: () => void;
  focusActiveTab: () => void;
  dispose: () => void;
}

function buildHeader(callbacks: WorkspaceShellCallbacks): {
  head: HTMLElement;
  subtitle: HTMLElement;
  gear: HTMLButtonElement;
} {
  const head = el("header", "tws-head");
  const back = el("button", "d-btn is-ghost is-small tws-back") as HTMLButtonElement;
  back.type = "button";
  back.title = t("takeoffWorkspace.backTitle");
  back.innerHTML = icon("chevronLeft", 14);
  back.append(el("span", "", t("takeoffWorkspace.back")));
  back.addEventListener("click", () => callbacks.onBack());

  const titleBlock = el("div", "tws-title-block");
  const titleTile = el("span", "tws-title-tile");
  titleTile.innerHTML = icon("schedule", 16);
  const titleText = el("div", "tws-title-text");
  const title = el("h1", "", t("takeoffWorkspace.title"));
  title.id = "tws-title";
  const subtitle = el("p", "tws-subtitle");
  titleText.append(title, subtitle);
  titleBlock.append(titleTile, titleText);

  const headActions = el("div", "tws-head-actions");
  headActions.dataset.twsHeadActions = "";
  const gear = el("button", "d-iconbtn tws-icon-btn tws-gear") as HTMLButtonElement;
  gear.type = "button";
  gear.innerHTML = icon("settings", 16);
  const definitionsLabel = t("takeoffWorkspace.tab.definitions");
  gear.title = definitionsLabel;
  gear.setAttribute("aria-label", definitionsLabel);
  gear.setAttribute("aria-pressed", "false");
  gear.addEventListener("click", () => callbacks.onOpenDefinitions());
  head.append(back, titleBlock, headActions, gear);
  return { head, subtitle, gear };
}

/** Neutral placeholder until L2b mounts the shared Definitioner builders. */
function buildDefinitionsPanel(): HTMLElement {
  const panel = el("section", "tws-view tws-view-definitions") as HTMLElement;
  panel.id = "tws-view-definitions";
  panel.dataset.twsView = "definitions";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "tws-tab-definitions");
  panel.tabIndex = 0;
  panel.hidden = true;

  const rail = el("aside", "tws-rail tws-defs-rail");
  rail.setAttribute("aria-label", t("takeoffWorkspace.tab.definitions"));
  rail.dataset.twsMount = "definitions-rail";

  const center = el("div", "tws-center");
  center.dataset.twsMount = "definitions-center";
  const viewbar = el("div", "tws-viewbar");
  const heading = el("h2", "tws-viewbar-title", t("takeoffWorkspace.tab.definitions"));
  heading.id = "tws-heading-definitions";
  heading.dataset.twsViewHeading = "definitions";
  heading.tabIndex = -1;
  viewbar.append(heading);
  const placeholder = el("div", "tws-view-placeholder");
  const empty = el("div", "d-empty");
  const emptyIcon = el("span", "d-empty-icon");
  emptyIcon.innerHTML = icon("settings", 18);
  empty.append(emptyIcon, el("span", "", t("takeoffWorkspace.view.placeholder")));
  placeholder.append(empty);
  center.append(viewbar, placeholder);
  panel.append(rail, center);
  return panel;
}

export function createWorkspaceShell(callbacks: WorkspaceShellCallbacks): WorkspaceShell {
  const root = el("main", "tws");
  root.setAttribute("aria-labelledby", "tws-title");
  const { head, subtitle, gear } = buildHeader(callbacks);
  const { tabs, buttons: tabButtons, counts: tabCounts } = createTabs(callbacks.onSelectView);

  const body = el("div", "tws-body");
  const panels = new Map<TakeoffWorkspaceView, HTMLElement>();
  for (const view of TAKEOFF_WORKSPACE_VIEWS) {
    if (view === "definitions") {
      const panel = buildDefinitionsPanel();
      body.append(panel);
      panels.set(view, panel);
    } else if (isTakeoffPrimaryView(view)) {
      const panel = buildPrimaryPanel(view);
      body.append(panel);
      panels.set(view, panel);
    }
  }
  root.append(head, tabs, body);

  let disposed = false;

  const updateSummary = (): void => {
    const project = store.project;
    const summary = takeoffWorkspaceProjectSummary(project);
    subtitle.textContent = summary
      ? t("takeoffWorkspace.subtitle", {
          name: summary.name,
          pages: summary.pages,
          objects: summary.objects,
        })
      : "";
    tabCounts.get("schedules")!.textContent = String(project?.schedules.length ?? 0);
    tabCounts.get("spaces")!.textContent = String(project?.spaces.length ?? 0);
  };

  const focusActiveTab = (): void => {
    const active = [...tabButtons.entries()].find(
      ([, button]) => button.getAttribute("aria-selected") === "true",
    )?.[1];
    active?.focus({ preventScroll: true });
  };

  const render = (state: WorkspaceRenderState): void => {
    if (disposed) return;
    updateSummary();
    for (const view of TAKEOFF_WORKSPACE_VIEWS) {
      const active = view === state.view;
      const button = tabButtons.get(view)!;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      const panel = panels.get(view)!;
      panel.hidden = !active;
    }
    const definitionsActive = state.view === "definitions";
    gear.classList.toggle("is-active", definitionsActive);
    gear.setAttribute("aria-pressed", String(definitionsActive));
    if (state.focus === "tab") focusActiveTab();
  };

  return {
    root,
    render,
    updateSummary,
    focusActiveTab,
    dispose: () => {
      disposed = true;
      clear(root);
    },
  };
}
