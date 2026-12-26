/**
 * Public surface of the schedules feature. Other modules import only this
 * index: the pure model, the cards and the right-dock panel/builder.
 * The measurement and space sources stay internal so one engine computes every
 * table.
 */
export * from "./model";
export * from "./model/view";
export * from "./layout";
export * from "./placement";
export * from "./csv";
export * from "./csvUi";
export {
  clearSummaryFilters,
  createAndPlaceStandardSchedule,
  createStandardSchedule,
  deleteScheduleWithPlacements,
  DOCK_PREVIEW_ROW_LIMIT,
  isSummaryOpen,
  navigateScheduleRow,
  openPlacementDialog,
  openRowRangeDialog,
  openScheduleBuilder,
  panelTable,
  placementMeasure,
  renderSummaryPanel,
  scheduleDeleteMessage,
  scheduleEmptyState,
  SCHEDULE_ROW_HEIGHT,
  setSummaryFilter,
  setSummaryOpen,
  setSummarySelectedScheduleId,
  summaryFiltersActive,
  summaryPanelFilters,
  summarySelectedScheduleId,
  syncSummaryProject,
  tableWindow,
  toggleSummary,
} from "./ui";
export { settlePanelTable } from "./ui/panelTable";
export type { PanelTableSettleOptions } from "./ui/panelTable";
export type {
  DeleteScheduleOutcome,
  PanelTableOptions,
  PlacementHost,
  PlacementOptions,
  ScheduleRowNavigationHost,
  SummaryPanelFilters,
  SummaryPanelHost,
} from "./ui";
export { cachedSummary, clearSummaryCache, computeSummary, summaryCacheKey } from "./summary";
/** The shared KPI-card rendering, also mounted by the takeoff workspace overview. */
export { summaryCardsElement } from "./ui/panelCards";
export type {
  CustomSummaryCardValue,
  SummaryCardValue,
  SummaryModel,
  SummaryTable,
  SummaryTableRow,
} from "./summary";
