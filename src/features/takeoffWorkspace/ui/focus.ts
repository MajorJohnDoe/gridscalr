import {
  isTakeoffPrimaryView,
  type TakeoffWorkspaceTarget,
  type TakeoffWorkspaceView,
} from "../model/navigation";
/**
 * Focus and pulse resolution for deep links into the workspace. Objects and
 * cards own their row focus through the shared builders; this helper handles
 * controls, cross-section rows, heading fallbacks and the short pulse.
 */
export type WorkspaceFocusMode = "target" | "tab" | "none";

export interface WorkspaceFocusIdentity {
  id?: string;
  tab?: string;
  marker?: string;
  defsSection?: string;
}

/** Captures the stable DOM identity of a focused control across shell relabels. */
export function captureWorkspaceFocusIdentity(active: HTMLElement): WorkspaceFocusIdentity | null {
  const identity: WorkspaceFocusIdentity = {};
  if (active.id) identity.id = active.id;
  if (active.dataset.twsTab) identity.tab = active.dataset.twsTab;
  if (active.dataset.twsFocus) identity.marker = active.dataset.twsFocus;
  if (active.dataset.defsSection) identity.defsSection = active.dataset.defsSection;
  return Object.keys(identity).length > 0 ? identity : null;
}

export function findWorkspaceFocusTarget(
  root: HTMLElement,
  identity: WorkspaceFocusIdentity | null,
): HTMLElement | null {
  if (!identity) return null;
  const selector = "[id], [data-tws-tab], [data-tws-focus], [data-defs-section]";
  const elements = [...root.querySelectorAll<HTMLElement>(selector)];
  if (identity.id) {
    const byId = elements.find((node) => node.id === identity.id);
    if (byId) return byId;
  }
  if (identity.tab) {
    const byTab = elements.find((node) => node.dataset.twsTab === identity.tab);
    if (byTab) return byTab;
  }
  if (identity.marker) {
    const byMarker = elements.find((node) => node.dataset.twsFocus === identity.marker);
    if (byMarker) return byMarker;
  }
  if (identity.defsSection) {
    const bySection = elements.find((node) => node.dataset.defsSection === identity.defsSection);
    if (bySection) return bySection;
  }
  return null;
}

export function focusWorkspaceNodeIfPossible(node: HTMLElement | null): boolean {
  if (!node || !node.isConnected) return false;
  if ("disabled" in node && (node as HTMLButtonElement).disabled) return false;
  node.focus({ preventScroll: true });
  return document.activeElement === node;
}

export interface WorkspaceFocusContext {
  panelFor: (view: TakeoffWorkspaceView) => HTMLElement | null;
  definitionsSection: () => HTMLElement | null;
  startPulse: (element: HTMLElement) => void;
}
function isDisabledControl(node: HTMLElement): boolean {
  return "disabled" in node && Boolean((node as HTMLButtonElement).disabled);
}
export function focusNode(node: HTMLElement): boolean {
  if (isDisabledControl(node)) return false;
  if (!node.matches("input, select, textarea, button, [tabindex]")) node.tabIndex = -1;
  node.focus({ preventScroll: true });
  if (document.activeElement !== node) return false;
  node.scrollIntoView?.({ block: "nearest" });
  return true;
}
export function headingIn(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;
  return (
    root.querySelector<HTMLElement>("[data-tws-view-heading]") ??
    root.querySelector<HTMLElement>("h2, h3, h4")
  );
}
export function findByStableId(root: HTMLElement, id: string): HTMLElement | null {
  const candidates = root.querySelectorAll<HTMLElement>(
    "[data-tws-target-id], [data-object-id], [data-card-id], [data-custom-card-id]",
  );
  for (const candidate of candidates) {
    if (
      candidate.dataset.twsTargetId === id ||
      candidate.dataset.objectId === id ||
      candidate.dataset.cardId === id ||
      candidate.dataset.customCardId === id
    ) {
      return candidate;
    }
  }
  return null;
}
function usableOrFallback(
  node: HTMLElement | null,
  fallback: HTMLElement | null,
): HTMLElement | null {
  if (node && !isDisabledControl(node)) return node;
  return fallback;
}
const CUSTOM_FIELDS_TARGET = "[data-tws-focus='customFields'], .spaces-fields";
function pulseElementFor(
  target: TakeoffWorkspaceTarget,
  context: WorkspaceFocusContext,
): HTMLElement | null {
  if (isTakeoffPrimaryView(target.view)) {
    const panel = context.panelFor(target.view);
    if (!panel) return null;
    const fallback = headingIn(panel);
    if (target.focusControl === "customFields") {
      return usableOrFallback(panel.querySelector<HTMLElement>(CUSTOM_FIELDS_TARGET), fallback);
    }
    if (target.focusId) {
      return usableOrFallback(findByStableId(panel, target.focusId), fallback);
    }
    return fallback;
  }
  const sectionRoot = context.definitionsSection();
  if (!sectionRoot) return null;
  const fallback = headingIn(sectionRoot);
  if (target.focusControl === "manageFields") {
    const manage = sectionRoot.querySelector<HTMLElement>(
      ".takeoff-fields .d-btn.is-primary, [data-tws-focus='manageFields']",
    );
    return usableOrFallback(manage, fallback);
  }
  if (target.focusControl === "customFields") {
    return usableOrFallback(
      sectionRoot.querySelector<HTMLElement>("[data-tws-focus='customFields']"),
      fallback,
    );
  }
  if (target.focusId) {
    return usableOrFallback(findByStableId(sectionRoot, target.focusId), fallback);
  }
  return fallback;
}
export function focusWorkspaceTarget(
  target: TakeoffWorkspaceTarget,
  context: WorkspaceFocusContext,
): void {
  const primaryPanel = isTakeoffPrimaryView(target.view) ? context.panelFor(target.view) : null;
  const sectionRoot = target.view === "definitions" ? context.definitionsSection() : null;
  const rootForTarget = primaryPanel ?? sectionRoot;
  const heading = headingIn(primaryPanel ?? sectionRoot);

  // The shared objects/cards builders focus the row editor/card after mount
  // when they were given a focusId and no alternate control hint. The row still
  // receives immediate focus so focus never drops to the document.
  let focusElement: HTMLElement | null = null;
  if (target.focusControl === "manageFields") {
    focusElement =
      rootForTarget?.querySelector<HTMLElement>(
        ".takeoff-fields .d-btn.is-primary, [data-tws-focus='manageFields']",
      ) ?? null;
  } else if (target.focusControl === "customFields") {
    focusElement = rootForTarget?.querySelector<HTMLElement>(CUSTOM_FIELDS_TARGET) ?? null;
  } else if (target.focusId) {
    focusElement = rootForTarget ? findByStableId(rootForTarget, target.focusId) : null;
  }
  if (!focusElement || isDisabledControl(focusElement)) focusElement = heading;

  const focused = focusElement ? focusNode(focusElement) : false;
  if (!focused && heading && heading !== focusElement) focusNode(heading);

  if (target.pulse) {
    const pulseTarget = pulseElementFor(target, context) ?? (focused ? focusElement : heading);
    if (pulseTarget) context.startPulse(pulseTarget);
  }
}
