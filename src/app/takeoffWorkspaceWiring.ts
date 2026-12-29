import {
  attachTakeoffWorkspace,
  closeTakeoffWorkspace,
  legacyOrderTarget,
  legacySpacesTarget,
  openTakeoffWorkspace,
  type TakeoffQuantityExportKind,
  type TakeoffWorkspaceController,
  type TakeoffWorkspaceHostActions,
} from "../features/takeoffWorkspace";
import {
  configureSpaceLinkFlowHost,
  disposeSpaceLinkFlow,
  type SpaceLinkFlowRestoreOutcome,
} from "../features/spaceLinkFlow";
import { setSummaryOpen } from "../features/schedules";
import { setInspectorCollapsed } from "../ui/sidebar";
import type { PanelActions } from "../ui/panels";
import type { ShellRefs } from "../ui/shell";

/**
 * Keeps App.ts to lifecycle only: attaches the workspace controller to the
 * shell's top-level host, forwards existing host actions and toggles the
 * drawing-workspace class while open.
 */

export type TakeoffWorkspaceWiringActions = Pick<
  PanelActions,
  | "navigateToItem"
  | "goToPage"
  | "getPageSize"
  | "exportAs"
  | "exportScheduleCsv"
  | "importScheduleCsv"
  | "showTakeoffExcludedMarkups"
  | "refresh"
>;

let active: TakeoffWorkspaceController | null = null;

export function attach(
  refs: Pick<ShellRefs, "root" | "takeoffWorkspaceHost" | "canvasHost">,
  actions: Partial<TakeoffWorkspaceWiringActions> = {},
): void {
  const hostActions: TakeoffWorkspaceHostActions = {
    navigateToItem: actions.navigateToItem,
    openProperties: actions.navigateToItem
      ? (pageId, layerId, itemId) => {
          setSummaryOpen(false);
          setInspectorCollapsed(false);
          actions.navigateToItem?.(pageId, layerId, itemId);
          actions.refresh?.();
        }
      : undefined,
    goToPage: actions.goToPage,
    focusDrawing: () => {
      const canvas = refs.canvasHost.querySelector<HTMLElement>(".canvas-interaction");
      canvas?.focus({ preventScroll: true });
    },
    pageSize: actions.getPageSize,
    exportScheduleCsv: actions.exportScheduleCsv,
    importScheduleCsv: actions.importScheduleCsv,
    exportQuantity: actions.exportAs
      ? (kind: TakeoffQuantityExportKind) => actions.exportAs?.(kind)
      : undefined,
    showTakeoffExcludedMarkups: actions.showTakeoffExcludedMarkups,
  };
  active?.dispose();
  active = attachTakeoffWorkspace({
    host: refs.takeoffWorkspaceHost,
    onOpenChange: (open) => {
      refs.root.classList.toggle("is-takeoff-workspace", open);
    },
    ...hostActions,
  });
  configureSpaceLinkFlowHost({
    suspendWorkspace: () => closeTakeoffWorkspace(),
    restoreWorkspace: (outcome) => restoreFlowWorkspace(refs.takeoffWorkspaceHost, outcome),
  });
}

function restoreFlowWorkspace(host: HTMLElement, outcome: SpaceLinkFlowRestoreOutcome): void {
  if (!outcome.cancelled) {
    openTakeoffWorkspace({ view: "spaces", focusId: outcome.spaceId, pulse: true });
    return;
  }
  if (!openTakeoffWorkspace()) return;
  const findRow = () =>
    [...host.querySelectorAll<HTMLElement>("[data-space-id]")].find(
      (node) => node.dataset.spaceId === outcome.spaceId,
    );
  let row = findRow();
  if (row && row.getAttribute("aria-selected") !== "true") {
    if (!openTakeoffWorkspace({ view: "spaces", focusId: outcome.spaceId })) return;
    row = findRow();
  }
  const action = row?.querySelector<HTMLButtonElement>(
    outcome.mode === "link" ? ".space-link-action" : ".space-unlink-action",
  );
  const target =
    (action && !action.disabled ? action : null) ??
    row?.querySelector<HTMLButtonElement>(".space-edit-btn") ??
    row ??
    host.querySelector<HTMLElement>("[data-tws-view-heading='spaces']");
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: "nearest" });
}

/** Reopens the workspace at its last active view and Definitioner section. */
export function openWorkspace(): void {
  openTakeoffWorkspace();
}

/** Legacy Order/Beställning alias: opens the workspace Beställning view. */
export function openOrder(): void {
  openTakeoffWorkspace(legacyOrderTarget());
}

/** Legacy Spaces/Utrymmen alias: opens the workspace Utrymmen view. */
export function openSpaces(): void {
  openTakeoffWorkspace(legacySpacesTarget());
}

export function dispose(): void {
  disposeSpaceLinkFlow();
  active?.dispose();
  active = null;
}
