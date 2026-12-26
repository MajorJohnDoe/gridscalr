import { t } from "../../i18n";
import { setItemsTakeoffExcluded } from "../../model/commands";
import type { SelectionRef } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import { refreshQuantitiesPanel, resetQuantityPanelFilters } from "../quantities";
import type { TakeoffWorkspaceTargetInput } from "./model/navigation";
import type { TakeoffOrderObjectAction, TakeoffOrderSelectionState } from "./model/order";
import {
  setTakeoffWorkspaceOrderSelection,
  type TakeoffWorkspaceSessionState,
} from "./model/session";

/**
 * Controller-side Beställning helpers: restore-to-takeoff in one caller-owned
 * mutation, session filter reset with a live repaint, and object deep-link
 * revalidation. Project rules stay in the model commands; no-ops never add an
 * undo step or toast.
 */

export function runTakeoffOrderRestore(refs: readonly SelectionRef[]): number {
  if (!store.project || store.readOnly || !refs.length) return 0;
  let changed = 0;
  store.mutateIfChanged((current) => {
    changed = setItemsTakeoffExcluded(current, [...refs], false).changed;
    return changed > 0;
  }, "change");
  if (changed > 0) {
    toast(t("app.itemsIncludedInTakeoff", { count: changed }), "success");
  }
  return changed;
}

export function clearTakeoffOrderFilters(): void {
  if (!store.project) return;
  resetQuantityPanelFilters();
  refreshQuantitiesPanel();
}

export function navigateTakeoffOrderObject(
  action: TakeoffOrderObjectAction,
  navigate: (target: TakeoffWorkspaceTargetInput) => void,
): void {
  const project = store.project;
  if (!project || !action.targetId) return;
  const exists =
    action.kind === "category"
      ? project.categories.some((entry) => entry.id === action.targetId)
      : action.kind === "countType"
        ? project.countTypes.some((entry) => entry.id === action.targetId)
        : false;
  if (!exists) return;
  navigate({ view: "definitions", section: "objects", focusId: action.targetId });
}

export interface TakeoffOrderHandlerDeps {
  syncState: () => void;
  getState: () => TakeoffWorkspaceSessionState;
  setState: (state: TakeoffWorkspaceSessionState) => void;
  navigate: (target: TakeoffWorkspaceTargetInput) => void;
  isDisposed?: () => boolean;
}

export function createTakeoffOrderShellHandlers(deps: TakeoffOrderHandlerDeps) {
  return {
    onOrderSessionChange: (selection: TakeoffOrderSelectionState): void => {
      if (deps.isDisposed?.() || !store.project) return;
      deps.syncState();
      deps.setState(setTakeoffWorkspaceOrderSelection(deps.getState(), selection));
    },
    onOrderRestoreExcluded: (refs: readonly SelectionRef[]): void => {
      runTakeoffOrderRestore(refs);
    },
    onOrderClearFilters: (): void => clearTakeoffOrderFilters(),
    onOrderEditObject: (action: TakeoffOrderObjectAction): void =>
      navigateTakeoffOrderObject(action, deps.navigate),
  };
}
