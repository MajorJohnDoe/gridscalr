import type { Project } from "../../model/types";
import {
  createQuantityFilterState,
  emptyQuantitySummaryCache,
  sanitizeFilters,
  type QuantityExportScope,
  type QuantityFilterState,
  type QuantitySummaryCache,
} from "./model";

/** The panel's single mutable session state: filters, cache and mount point. */
export interface QuantityPanelState extends QuantityFilterState {
  projectIdentity: string;
  cache: QuantitySummaryCache;
  activeContainer: HTMLElement | null;
  /**
   * Session-only export scope shared by the Order dialog and the Takeoff tab
   * export bar, so both surfaces always export the same rows. Defaults to the
   * complete report ("all"), the behaviour every export had before the
   * explicit selector existed.
   */
  exportScope: QuantityExportScope;
}

export function createQuantityPanelState(): QuantityPanelState {
  return {
    ...createQuantityFilterState(),
    projectIdentity: "",
    cache: emptyQuantitySummaryCache(),
    activeContainer: null,
    exportScope: "all",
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

/** Set the include-hidden flag (the "why is a number missing" remedy). */
export function setQuantityPanelIncludeHidden(
  value: boolean,
  state: QuantityPanelState = quantityPanelState,
): void {
  state.includeHidden = value;
  state.cache = emptyQuantitySummaryCache();
}

/** Apply the pure sanitiser to the one mutable state object. */
export function sanitizeQuantityPanelFilters(state: QuantityPanelState, project: Project): void {
  Object.assign(state, sanitizeFilters(project, state));
}
