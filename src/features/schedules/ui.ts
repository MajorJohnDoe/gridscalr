/**
 * UI surface of the schedules feature. The panel and the builder own their DOM;
 * the shell only renders the panel and toggles the tab.
 */
export { renderSummaryPanel, navigateScheduleRow } from "./ui/panel";
export type { ScheduleRowNavigationHost, SummaryPanelHost } from "./ui/panel";
export { emptyState as scheduleEmptyState } from "./ui/panelNotice";
export { panelTable, SCHEDULE_ROW_HEIGHT, tableWindow } from "./ui/panelTable";
export type { PanelTableOptions } from "./ui/panelTable";
export {
  deleteScheduleWithPlacements,
  scheduleDeleteMessage,
  type DeleteScheduleOutcome,
} from "./ui/scheduleDelete";
export { openScheduleBuilder } from "./ui/builder";
export {
  createAndPlaceStandardSchedule,
  createStandardSchedule,
  openPlacementDialog,
  openRowRangeDialog,
  placementMeasure,
} from "./ui/placement";
export type { PlacementHost, PlacementOptions } from "./ui/placement";
export {
  clearSummaryFilters,
  isSummaryOpen,
  setSummaryFilter,
  setSummaryOpen,
  setSummarySelectedScheduleId,
  summaryFiltersActive,
  summaryPanelFilters,
  summarySelectedScheduleId,
  syncSummaryProject,
  toggleSummary,
} from "./ui/state";
export { DOCK_PREVIEW_ROW_LIMIT } from "./ui/panel";
export type { SummaryPanelFilters } from "./ui/state";
