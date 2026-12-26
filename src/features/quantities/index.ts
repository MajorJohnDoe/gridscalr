/**
 * Public surface for the quantities panel. Other modules mount and unmount the
 * panel; the pure filter, cache and summary rules are exported for its tests.
 */
export {
  mountQuantities,
  refreshQuantitiesPanel,
  unmountQuantities,
  type QuantitiesMountOptions,
} from "./ui";
export { renderQuantityKpis, renderQuantityTable } from "./summary";
export {
  createQuantityFilterState,
  emptyQuantitySummaryCache,
  findQuantityRow,
  quantityCacheKey,
  quantityFiltersFor,
  quantityRowKey,
  resolveQuantitySummary,
  sanitizeFilters,
  summaryCacheIsReusable,
  takeoffExcludedNoticeCount,
} from "./model";
export { quantityPanelState, resetQuantityPanelFilters } from "./state";
export type {
  QuantityFilterState,
  QuantityPageFilter,
  QuantityRowSelection,
  QuantitySummaryCache,
  QuantityTraceRequest,
} from "./model";
