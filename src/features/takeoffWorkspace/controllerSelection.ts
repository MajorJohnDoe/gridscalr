import { createScheduleViewState } from "../../model/scheduleView";
import type { Project } from "../../model/types";
import {
  cachedSchedule,
  findSchedule,
  resolveScheduleView,
  scheduleDisplayEntries,
} from "../schedules";
import { resolveTakeoffWorkspaceRowSelection } from "./model/selection";
import {
  resolveTakeoffWorkspaceScheduleSelection,
  selectTakeoffWorkspaceRows,
  selectTakeoffWorkspaceSchedule,
  type TakeoffWorkspaceSessionState,
} from "./model/session";

/**
 * Revalidates the session schedule and selected row against the live project,
 * saved schedules and the current session view (filters, search, grouping,
 * columns, collapsed groups). Uses the same cached schedule result the table
 * renders; never mutates the project.
 */
export function resolveTakeoffWorkspaceSessionSelection(
  state: TakeoffWorkspaceSessionState,
  project: Project | null | undefined,
  revision: number,
): TakeoffWorkspaceSessionState {
  if (!project) return state;
  let next = state;
  const scheduleId = resolveTakeoffWorkspaceScheduleSelection(
    project.schedules,
    next.selectedScheduleId,
  );
  if (scheduleId !== next.selectedScheduleId) {
    next = selectTakeoffWorkspaceSchedule(next, scheduleId);
  }
  if (next.view !== "schedules") return next;
  const schedule = findSchedule(project, next.selectedScheduleId);
  if (!schedule) {
    return next.selectedRowIds.length ? selectTakeoffWorkspaceRows(next, []) : next;
  }
  const view = next.scheduleViews[schedule.id] ?? createScheduleViewState();
  const resolved = resolveScheduleView(project, schedule, view);
  const result = cachedSchedule(revision, project, schedule, resolved.computeOptions);
  const selected = resolveTakeoffWorkspaceRowSelection(
    scheduleDisplayEntries(result),
    next.selectedRowIds,
    next.collapsedGroups[schedule.id],
  );
  const current = next.selectedRowIds;
  if (selected ? current.length === 1 && current[0] === selected : current.length === 0) {
    return next;
  }
  return selectTakeoffWorkspaceRows(next, selected ? [selected] : []);
}
