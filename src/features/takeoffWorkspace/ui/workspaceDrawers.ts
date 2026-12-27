import { t, type MessageKey } from "../../../i18n";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { TakeoffDefinitionsSection, TakeoffWorkspaceView } from "../model/navigation";
import { TAB_LABEL_KEYS } from "./tabs";

/**
 * Narrow-layout panel drawers for the takeoff workspace (locked decision 14).
 * Below 1200 px the rail and inspector become header-toggled overlay drawers;
 * UI-local classes/attributes preserve view DOM, scroll, filters, selections
 * and drafts. From 1200 px up the toggles hide and the 3-pane grid stays.
 */

const NARROW_QUERY = "(max-width: 1199px)";
const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");
const SURFACES = ["rail", "inspector"] as const;

export type WorkspaceDrawerSurface = (typeof SURFACES)[number];

export interface WorkspaceDrawerSyncState {
  view: TakeoffWorkspaceView;
  section: TakeoffDefinitionsSection;
  panel: HTMLElement;
  projectIdentity: string;
  navigation?: boolean;
}

export interface WorkspaceDrawers {
  toggles: HTMLElement;
  scrim: HTMLElement;
  sync: (state: WorkspaceDrawerSyncState) => void;
  close: (restoreFocus?: boolean) => void;
  dispose: () => void;
}

interface ActiveContext {
  view: TakeoffWorkspaceView;
  section: TakeoffDefinitionsSection;
  panel: HTMLElement;
  projectIdentity: string;
  surfaces: Record<WorkspaceDrawerSurface, HTMLElement | null>;
}

function narrowViewport(): boolean {
  if (typeof window.matchMedia !== "function") return false;
  return window.matchMedia(NARROW_QUERY).matches === true;
}

function directSurface(panel: HTMLElement, surface: WorkspaceDrawerSurface): HTMLElement | null {
  const className = surface === "rail" ? "tws-rail" : "tws-inspector";
  for (const child of panel.children) {
    if (child instanceof HTMLElement && child.classList.contains(className)) return child;
  }
  return null;
}

function visibleFocusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (node) => !node.hasAttribute("disabled") && !node.hidden && !node.closest("[inert], [hidden]"),
  );
}

export function createWorkspaceDrawers(): WorkspaceDrawers {
  const toggles = el("div", "tws-layout-toggles");
  toggles.hidden = true;
  toggles.dataset.twsLayoutToggles = "";
  toggles.setAttribute("role", "group");
  toggles.setAttribute("aria-label", t("takeoffWorkspace.layout.togglesAria"));
  const scrim = el("div", "tws-drawer-scrim");
  scrim.dataset.twsDrawerScrim = "";
  scrim.hidden = true;
  scrim.setAttribute("aria-hidden", "true");

  const buttons: Record<WorkspaceDrawerSurface, HTMLButtonElement> = {
    rail: el("button", "d-iconbtn tws-icon-btn tws-layout-toggle") as HTMLButtonElement,
    inspector: el("button", "d-iconbtn tws-icon-btn tws-layout-toggle") as HTMLButtonElement,
  };
  for (const surface of SURFACES) {
    const button = buttons[surface];
    button.type = "button";
    button.dataset.twsLayoutToggle = surface;
    button.innerHTML = icon(surface === "rail" ? "panelLeft" : "panelRight", 16);
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => open(surface));
    toggles.append(button);
  }
  scrim.addEventListener("click", () => close(true));

  let current: ActiveContext | null = null;
  let openSurface: WorkspaceDrawerSurface | null = null;
  let restoreTarget: HTMLButtonElement | null = null;
  let coveredCenter: HTMLElement | null = null;
  let disposed = false;

  const openElement = (): HTMLElement | null =>
    openSurface && current ? current.surfaces[openSurface] : null;

  function surfaceAvailable(surface: WorkspaceDrawerSurface): boolean {
    const element = current?.surfaces[surface] ?? null;
    return Boolean(element && !element.hidden);
  }

  function labelFor(surface: WorkspaceDrawerSurface, expanded: boolean): string {
    const view = current ? t(TAB_LABEL_KEYS[current.view]) : "";
    const key: MessageKey =
      surface === "rail"
        ? expanded
          ? "takeoffWorkspace.layout.hideRail"
          : "takeoffWorkspace.layout.showRail"
        : expanded
          ? "takeoffWorkspace.layout.hideInspector"
          : "takeoffWorkspace.layout.showInspector";
    return t(key, { view });
  }

  function syncToggle(surface: WorkspaceDrawerSurface): void {
    const button = buttons[surface];
    const available = surfaceAvailable(surface);
    const expanded = available && narrowViewport() && openSurface === surface;
    button.hidden = !available;
    button.disabled = !available;
    button.classList.toggle("is-active", expanded);
    button.setAttribute("aria-expanded", String(expanded));
    if (available && current) {
      const element = current.surfaces[surface]!;
      button.setAttribute("aria-controls", element.id);
      const label = labelFor(surface, expanded);
      button.setAttribute("aria-label", label);
      button.title = label;
    } else {
      button.removeAttribute("aria-controls");
    }
  }

  function applyCoveredCenter(cover: boolean): void {
    let next: HTMLElement | null = null;
    if (cover && current) {
      for (const child of current.panel.children) {
        if (child instanceof HTMLElement && child.classList.contains("tws-center")) {
          next = child;
          break;
        }
      }
    }
    if (next === coveredCenter) return;
    coveredCenter?.removeAttribute("aria-hidden");
    coveredCenter = next;
    if (next) next.setAttribute("aria-hidden", "true");
  }

  function applySurfaceState(): void {
    const isNarrow = narrowViewport();
    for (const surface of SURFACES) {
      const element = current?.surfaces[surface] ?? null;
      if (!element) continue;
      const expanded = isNarrow && openSurface === surface && !element.hidden;
      element.classList.toggle("is-drawer-open", expanded);
      if (isNarrow) {
        if (expanded) {
          element.removeAttribute("aria-hidden");
          element.removeAttribute("inert");
        } else {
          if (element.contains(document.activeElement))
            buttons[surface].focus({ preventScroll: true });
          element.setAttribute("aria-hidden", "true");
          element.setAttribute("inert", "");
        }
      } else {
        element.removeAttribute("aria-hidden");
        element.removeAttribute("inert");
      }
    }
    if (current) {
      current.panel.classList.toggle("is-rail-open", isNarrow && openSurface === "rail");
      current.panel.classList.toggle("is-inspector-open", isNarrow && openSurface === "inspector");
    }
    applyCoveredCenter(isNarrow && Boolean(openSurface));
    scrim.hidden = !(isNarrow && openSurface);
    const available = SURFACES.some((surface) => surfaceAvailable(surface));
    toggles.hidden = !current || !available;
  }

  function syncAll(): void {
    syncToggle("rail");
    syncToggle("inspector");
    applySurfaceState();
  }

  function focusInto(element: HTMLElement): void {
    const first = visibleFocusables(element)[0];
    if (first) {
      first.focus({ preventScroll: true });
      if (document.activeElement === first) return;
    }
    if (!element.hasAttribute("tabindex")) element.tabIndex = -1;
    element.focus({ preventScroll: true });
  }

  function close(restoreFocus = false): void {
    const surface = openSurface;
    if (!surface) return;
    openSurface = null;
    const trigger = restoreTarget ?? buttons[surface];
    restoreTarget = null;
    syncAll();
    if (restoreFocus && trigger.isConnected && !trigger.hidden && !trigger.disabled) {
      trigger.focus({ preventScroll: true });
    }
  }

  function open(surface: WorkspaceDrawerSurface): void {
    if (disposed || !narrowViewport() || !current) return;
    const trigger = buttons[surface];
    const element = current.surfaces[surface];
    if (!element || element.hidden || trigger.disabled) return;
    if (openSurface === surface) {
      close(true);
      return;
    }
    if (openSurface) close(false);
    openSurface = surface;
    restoreTarget = trigger;
    syncAll();
    focusInto(element);
  }

  function onDocumentKeyDown(event: KeyboardEvent): void {
    if (!openSurface || event.defaultPrevented || event.isComposing) return;
    if (event.key === "Escape") {
      if (document.querySelector(".dialog-layer, .popover, .menu-panel")) return;
      const target = event.target;
      if (target instanceof Element && target.closest(".dialog-layer, .popover, .menu-panel")) {
        return;
      }
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key !== "Tab") return;
    if (document.querySelector(".dialog-layer, .popover, .menu-panel")) return;
    const element = openElement();
    if (!element) return;
    const items = visibleFocusables(element);
    const active = document.activeElement;
    const index =
      active instanceof HTMLElement && element.contains(active) ? items.indexOf(active) : -1;
    if (index === -1 || (event.shiftKey ? index <= 0 : index === items.length - 1)) {
      event.preventDefault();
      items[event.shiftKey ? items.length - 1 : 0]?.focus({ preventScroll: true });
      if (!items.length) focusInto(element);
    }
  }

  function onDocumentPointerDown(event: PointerEvent): void {
    if (!openSurface) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (target instanceof Element && target.closest(".dialog-layer, .popover, .menu-panel")) return;
    const element = openElement();
    if (element?.contains(target)) return;
    if (buttons.rail.contains(target) || buttons.inspector.contains(target)) return;
    if (scrim.contains(target)) return;
    close(true);
  }

  function onDocumentFocusIn(event: FocusEvent): void {
    if (!openSurface || !current) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      current.panel.contains(target) &&
      target.closest(".tws-center") &&
      !openElement()?.contains(target)
    ) {
      close(false);
    }
  }

  function onResize(): void {
    if (disposed) return;
    if (!narrowViewport() && openSurface) close(false);
    if (openSurface) {
      const element = openElement();
      if (!element || element.hidden) close(false);
    }
    syncAll();
  }

  window.addEventListener("resize", onResize);
  document.addEventListener("keydown", onDocumentKeyDown);
  document.addEventListener("pointerdown", onDocumentPointerDown, true);
  document.addEventListener("focusin", onDocumentFocusIn);

  function sync(state: WorkspaceDrawerSyncState): void {
    if (disposed) return;
    const changed =
      !current ||
      current.view !== state.view ||
      current.section !== state.section ||
      current.panel !== state.panel ||
      current.projectIdentity !== state.projectIdentity ||
      Boolean(state.navigation);
    if (changed) {
      const focusInside = Boolean(openElement()?.contains(document.activeElement));
      if (openSurface) close(focusInside);
      const panel = state.panel;
      const surfaces = {
        rail: directSurface(panel, "rail"),
        inspector: directSurface(panel, "inspector"),
      } as Record<WorkspaceDrawerSurface, HTMLElement | null>;
      for (const surface of SURFACES) {
        const element = surfaces[surface];
        if (element) element.id = `tws-${state.view}-${surface}`;
      }
      current = {
        view: state.view,
        section: state.section,
        panel,
        projectIdentity: state.projectIdentity,
        surfaces,
      };
    } else if (current) {
      for (const surface of SURFACES) {
        current.surfaces[surface] =
          directSurface(current.panel, surface) ?? current.surfaces[surface];
      }
    }
    if (openSurface) {
      const element = openElement();
      if (!element || element.hidden || !narrowViewport()) close(false);
    }
    syncAll();
  }

  return {
    toggles,
    scrim,
    sync,
    close,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      close(false);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onDocumentKeyDown);
      document.removeEventListener("pointerdown", onDocumentPointerDown, true);
      document.removeEventListener("focusin", onDocumentFocusIn);
      scrim.remove();
      toggles.remove();
    },
  };
}
