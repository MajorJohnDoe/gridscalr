import {
  attachTakeoffWorkspace,
  legacyOrderTarget,
  legacySpacesTarget,
  legacyWorkspaceTarget,
  openTakeoffWorkspace,
  type TakeoffQuantityExportKind,
  type TakeoffWorkspaceController,
  type TakeoffWorkspaceHostActions,
} from "../features/takeoffWorkspace";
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
}

/** Opens the workspace at its default Mängdscheman view; host entry wiring. */
export function openWorkspace(): void {
  openTakeoffWorkspace(legacyWorkspaceTarget());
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
  active?.dispose();
  active = null;
}
