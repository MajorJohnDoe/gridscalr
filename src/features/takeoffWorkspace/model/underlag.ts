import type { ScheduleViewState } from "../../../model/scheduleView";
import type { Project, ScheduleDefinition } from "../../../model/types";
import {
  computeSchedule,
  resolveScheduleView,
  traceQuantity,
  type ResolvedScheduleView,
} from "../../schedules";
import { buildSourceDetails } from "./underlagDetails";
import { takeoffRowSpaceLinkEligibility } from "./underlagLinks";
import {
  buildUnderlagBasics,
  buildUnderlagGrouping,
  buildUnderlagIdentity,
  resolveUnderlagRow,
} from "./underlagResolve";
import type {
  TakeoffRowUnderlag,
  TakeoffRowUnderlagExcludedGroup,
  TakeoffRowUnderlagInput,
} from "./underlagTypes";

/**
 * Pure Radens underlag for one selected Mängdscheman row. Reuses the schedule
 * view/compute engine, the trace/reason engine, the spaces derived-area rules
 * and existing display helpers; returns structured data only and never
 * stores, mutates or depends on UI/view-only state.
 */

function isResolvedView(value: unknown): value is ResolvedScheduleView {
  return Boolean(
    value &&
    typeof value === "object" &&
    "computeOptions" in value &&
    "effectiveGroupBy" in value &&
    "filterValues" in value,
  );
}

function resolveView(
  project: Project,
  schedule: ScheduleDefinition,
  input: ResolvedScheduleView | Partial<ScheduleViewState> | null | undefined,
): ResolvedScheduleView {
  if (isResolvedView(input)) return input;
  return resolveScheduleView(
    project,
    schedule,
    input as Partial<ScheduleViewState> | null | undefined,
  );
}

function scheduleExcludedGroups(
  project: Project,
  schedule: ScheduleDefinition,
  resolved: ResolvedScheduleView,
): TakeoffRowUnderlagExcludedGroup[] {
  const trace = traceQuantity(project, {
    kind: "schedule",
    definition: schedule,
    extra: resolved.computeOptions.extra,
  });
  return trace.excluded.map((group) => ({
    reason: group.reason,
    scope: "schedule",
    refs: group.refs.map((ref) => ({ ...ref })),
    entityIds: [...group.entityIds],
    sampleNames: [...group.sampleNames],
    count: group.entityIds.length || group.refs.length,
  }));
}

/** Derives the inspector underlag for a selected schedule row id; null when no selection. */
export function takeoffWorkspaceRowUnderlag(
  input: TakeoffRowUnderlagInput,
): TakeoffRowUnderlag | null {
  if (!input) return null;
  const { project, schedule } = input;
  const rowId = typeof input.rowId === "string" ? input.rowId.trim() : "";
  if (!project || !schedule || !rowId) return null;
  const resolved = resolveView(project, schedule, input.view);
  const result =
    input.result && Array.isArray(input.result.rows)
      ? input.result
      : computeSchedule(project, schedule, resolved.computeOptions);
  const ref = resolveUnderlagRow(project, schedule, rowId, result);
  const identity = buildUnderlagIdentity(project, ref);
  const basics = buildUnderlagBasics(project, schedule, ref, identity);
  const grouping = buildUnderlagGrouping(project, schedule, resolved, ref.row);
  const details = buildSourceDetails(project, ref, identity);
  const link = takeoffRowSpaceLinkEligibility({
    project,
    schedule,
    result,
    rowId,
  });
  return {
    rowId: ref.rowId,
    source: ref.source,
    identity,
    basics,
    grouping,
    included: details.included,
    excluded: {
      row: details.excludedRow,
      schedule: scheduleExcludedGroups(project, schedule, resolved),
    },
    notices: details.notices,
    spaceArea: details.spaceArea,
    navigation: details.navigation,
    link,
  };
}

export { takeoffRowSpaceLinkEligibility } from "./underlagLinks";
export type * from "./underlagTypes";
