import {
  importScheduleCsvFlow,
  isSummaryOpen,
  requestSummarySection,
  setSummaryOpen,
} from "../features/schedules";
import { store } from "../state/store";
import { setInspectorCollapsed } from "../ui/sidebar";

/**
 * View → Takeoff and Ctrl+Alt+S. The panel lives in the right dock, so
 * opening it also expands the inspector. One repaint follows the change; no
 * project data is touched.
 */
export function toggleSummaryFlow(refresh: () => void): void {
  if (!store.project) return;
  const open = !isSummaryOpen();
  setSummaryOpen(open);
  if (open) setInspectorCollapsed(false);
  refresh();
}

/**
 * Ctrl+Alt+Q and View → Order quantities: open the Takeoff tab at its
 * Summary section (the Order maths as the first table) instead of a separate
 * dialog. The dialog remains in the code as a compatibility alias; the tab
 * is the single entry point. The section request is consumed by the next
 * panel render, which scrolls to and focuses it.
 */
export function openSummary(refresh: () => void): void {
  if (!store.project) return;
  setSummaryOpen(true);
  requestSummarySection("takeoff-summary");
  setInspectorCollapsed(false);
  refresh();
}

/** Returns true when the event was the Takeoff shortcut. */
export function summaryShortcut(event: KeyboardEvent, refresh: () => void): boolean {
  if (!event.altKey || event.code !== "KeyS") return false;
  event.preventDefault();
  toggleSummaryFlow(refresh);
  return true;
}

/** Opens the takeoff table CSV import flow and repaints the Takeoff panel after an apply. */
export function importScheduleCsv(scheduleId: string, refresh: () => void): void {
  void importScheduleCsvFlow(scheduleId, { refresh });
}
