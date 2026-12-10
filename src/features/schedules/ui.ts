/**
 * UI surface of the schedules feature. The panel and the builder own their DOM;
 * the shell only renders the panel and toggles the tab.
 */
export { renderSummaryPanel } from "./ui/panel";
export type { SummaryPanelHost } from "./ui/panel";
export { openScheduleBuilder } from "./ui/builder";
export {
  createAndPlaceStandardSchedule,
  createStandardSchedule,
  openPlacementDialog,
  openRowRangeDialog,
  placementMeasure,
} from "./ui/placement";
export type { PlacementHost, PlacementOptions } from "./ui/placement";
export { SCHEDULE_ROW_HEIGHT, tableWindow } from "./ui/panelTable";
export {
  clearSummaryFilters,
  consumeSummarySection,
  isSummaryOpen,
  requestSummarySection,
  setSummaryFilter,
  setSummaryOpen,
  setSummarySelectedScheduleId,
  summaryFiltersActive,
  summaryPanelFilters,
  summarySelectedScheduleId,
  syncSummaryProject,
  toggleSummary,
} from "./ui/state";
export type { SummaryPanelFilters } from "./ui/state";
