import type { Project } from "../../model/types";
import {
  createQuantityFilterState,
  emptyQuantitySummaryCache,
  sanitizeFilters,
  type QuantityFilterState,
  type QuantitySummaryCache,
  type QuantityTraceRequest,
} from "./model";
import type { QuantityFilters } from "../../model/quantity";

/** The panel's single mutable session state: filters, cache and mount points. */
export interface QuantityPanelState extends QuantityFilterState {
  projectIdentity: string;
  cache: QuantitySummaryCache;
  activeContainer: HTMLElement | null;
  /** Optional workspace rail the filters render into instead of the panel body. */
  activeRail: HTMLElement | null;
  /** Host callback for the outside-takeoff notice; set at mount, cleared at unmount. */
  onShowTakeoffExcluded: (() => void) | null;
  /** Host trace callback with the filters that produced the clicked number. */
  onTraceQuantity: ((request: QuantityTraceRequest, filters: QuantityFilters) => void) | null;
}

export function createQuantityPanelState(): QuantityPanelState {
  return {
    ...createQuantityFilterState(),
    projectIdentity: "",
    cache: emptyQuantitySummaryCache(),
    activeContainer: null,
    activeRail: null,
    onShowTakeoffExcluded: null,
    onTraceQuantity: null,
  };
}

export const quantityPanelState = createQuantityPanelState();

/**
 * Reset filters and the cache but keep the mounted container and project
 * identity: a reset button must not unmount the panel.
 */
export function resetQuantityPanelFilters(state: QuantityPanelState = quantityPanelState): void {
  Object.assign(state, createQuantityFilterState());
  state.cache = emptyQuantitySummaryCache();
}

/** Apply the pure sanitiser to the one mutable state object. */
export function sanitizeQuantityPanelFilters(state: QuantityPanelState, project: Project): void {
  Object.assign(state, sanitizeFilters(project, state));
}
