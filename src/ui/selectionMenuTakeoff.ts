import { t } from "../i18n";
import { buildLayerHierarchy } from "../model/layerHierarchy";
import { itemIsVisible } from "../model/layers";
import type { ResolvedSelection } from "../model/selection";
import { isCountedInTakeoff } from "../model/takeoff";
import type { Project } from "../model/types";
import type { PanelActions } from "./panels";
import type { PopoverItem } from "./popover";

/** Whole-selection takeoff state for the context-menu submenu. */
export interface TakeoffMenuState {
  /** Every selected item is already outside takeoff. */
  allExcluded: boolean;
  /** Every selected item is already counted in takeoff. */
  allIncluded: boolean;
  /** At least one item can still be removed (visible and unlocked, counted). */
  canExclude: boolean;
  /** At least one item can still be put back (visible and unlocked, excluded). */
  canInclude: boolean;
}

/**
 * Derives the submenu state from the resolved selection.
 *
 * Presence mirrors the Markups footer bulk bar exactly (see
 * `updateTakeoffBulkBar`): any non-empty selection in an editable session,
 * with no item-kind gate — the phase-2 command and the footer apply to the
 * whole selection as given. The per-direction flags follow the command's own
 * skip rules instead: locked items (item or ancestor layer) and effectively
 * hidden items cannot change, so a direction is enabled only when an
 * actionable item still needs it, while the check marks describe the whole
 * selection as it stands.
 */
export function takeoffMenuState(
  project: Project,
  entries: readonly ResolvedSelection[],
): TakeoffMenuState {
  const hierarchy = buildLayerHierarchy(project.layers);
  const actionable = entries.filter(
    (entry) => !entry.locked && itemIsVisible(entry.item, entry.layer, hierarchy),
  );
  return {
    allExcluded: entries.length > 0 && entries.every((entry) => !isCountedInTakeoff(entry.item)),
    allIncluded: entries.length > 0 && entries.every((entry) => isCountedInTakeoff(entry.item)),
    canExclude: actionable.some((entry) => isCountedInTakeoff(entry.item)),
    canInclude: actionable.some((entry) => !isCountedInTakeoff(entry.item)),
  };
}

/**
 * The "Takeoff" submenu of the shared item context menu, following the
 * "Set category" submenu idiom (hover/click toggle, arrow keys, `checked`
 * renders the popover's check mark and `aria-pressed` state).
 *
 * Both directions call the one host action the footer buttons call
 * (`setSelectionTakeoffExcluded`, one undo step with the changed/locked/
 * hidden result toast); "Show outside takeoff" calls the existing host
 * action that opens Markups on the built-in outside-takeoff preset. There
 * is no second implementation here. In a view-only session the caller never
 * builds this menu at all, so no mutation path exists there.
 */
export function takeoffSubmenuItem(
  project: Project,
  entries: readonly ResolvedSelection[],
  actions: Pick<PanelActions, "setSelectionTakeoffExcluded" | "showTakeoffExcludedMarkups">,
): PopoverItem | null {
  if (!entries.length) return null;
  const state = takeoffMenuState(project, entries);
  return {
    label: t("selection.takeoff"),
    icon: "calculator",
    children: [
      {
        label: t("markups.excludeFromTakeoff"),
        icon: "calculatorOff",
        checked: state.allExcluded,
        disabled: !state.canExclude,
        action: () => actions.setSelectionTakeoffExcluded(true),
      },
      {
        label: t("markups.includeInTakeoff"),
        icon: "calculator",
        checked: state.allIncluded,
        disabled: !state.canInclude,
        action: () => actions.setSelectionTakeoffExcluded(false),
      },
      { separator: true },
      {
        label: t("selection.showOutsideTakeoff"),
        icon: "eye",
        action: () => actions.showTakeoffExcludedMarkups(),
      },
    ],
  };
}
