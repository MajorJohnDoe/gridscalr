import { computeSchedule, resolveScheduleView } from "../../src/features/schedules";
import {
  takeoffWorkspaceRowUnderlag,
  type TakeoffRowUnderlag,
} from "../../src/features/takeoffWorkspace";
import type { Project, ScheduleDefinition } from "../../src/model/types";
import { addScheduleEntry } from "./takeoffWorkspace";

export function measurementSchedule(
  project: Project,
  id: string,
  extra: Partial<ScheduleDefinition> = {},
): ScheduleDefinition {
  return addScheduleEntry(project, id, id, "measurements", {
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", visible: true },
      { id: "c3", field: "unit", visible: true },
      { id: "c4", field: "category", visible: true },
    ],
    ...extra,
  });
}

export function spacesSchedule(
  project: Project,
  id: string,
  extra: Partial<ScheduleDefinition> = {},
): ScheduleDefinition {
  return addScheduleEntry(project, id, "Rooms", "spaces", {
    columns: [
      { id: "c1", field: "name", visible: true },
      { id: "c2", field: "area", visible: true },
    ],
    ...extra,
  });
}

export function computeFor(
  project: Project,
  schedule: ScheduleDefinition,
  view?: Parameters<typeof resolveScheduleView>[2],
) {
  const resolved = resolveScheduleView(project, schedule, view);
  const result = computeSchedule(project, schedule, resolved.computeOptions);
  return { resolved, result };
}

export function deriveUnderlag(
  project: Project,
  schedule: ScheduleDefinition,
  rowId: string,
  view?: Parameters<typeof resolveScheduleView>[2],
): TakeoffRowUnderlag | null {
  const { resolved, result } = computeFor(project, schedule, view);
  return takeoffWorkspaceRowUnderlag({ project, schedule, view: resolved, result, rowId });
}
