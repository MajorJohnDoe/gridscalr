/**
 * Public surface for the quantities panel. Other modules mount and unmount the
 * panel; the pure filter, cache and summary rules are exported for its tests.
 */
export { mountQuantities, unmountQuantities, type QuantitiesMountOptions } from "./ui";
export { renderQuantityKpis, renderQuantityTable } from "./summary";
export {
  createQuantityFilterState,
  emptyQuantitySummaryCache,
  quantityCacheKey,
  quantityFiltersFor,
  resolveQuantitySummary,
  sanitizeFilters,
  summaryCacheIsReusable,
  takeoffExcludedNoticeCount,
} from "./model";
export type { QuantityFilterState, QuantityPageFilter, QuantitySummaryCache } from "./model";
