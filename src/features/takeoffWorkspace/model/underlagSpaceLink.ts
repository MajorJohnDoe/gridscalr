import type { ScheduleViewState } from "../../../model/scheduleView";
import type {
  PageId,
  Project,
  ScheduleDefinition,
  SelectionRef,
  SpaceKind,
} from "../../../model/types";
import {
  computeSchedule,
  resolveScheduleView,
  type ResolvedScheduleView,
  type ScheduleResult,
} from "../../schedules";
import {
  linkMeasurement,
  linkProblem,
  spaceTree,
  unlinkMeasurement,
  type SpaceProblemCode,
} from "../../spaces";
import { takeoffRowSpaceLinkEligibility } from "./underlagLinks";
import type {
  TakeoffRowSpaceLinkReason,
  TakeoffRowSpaceLinkResolution,
  TakeoffRowUnderlag,
} from "./underlagTypes";

/**
 * Pure L4a3 row-space-link presentation, option and mutation planning. It
 * reuses `takeoffRowSpaceLinkEligibility`, `spaceTree` and the existing spaces
 * `linkProblem`/`linkMeasurement`/`unlinkMeasurement` rules; callers own the
 * store mutation and undo step.
 */

export type TakeoffRowSpaceLinkControl =
  | { visible: false; reason: TakeoffRowSpaceLinkReason | null }
  | {
      visible: true;
      enabled: true;
      spaceId: string | null;
      action: "link" | "change";
    }
  | { visible: true; enabled: false; reason: TakeoffRowSpaceLinkReason };

/** Whether the inspector renders a picker, and whether it is actionable. */
export function takeoffRowSpaceLinkControl(
  source: TakeoffRowUnderlag["source"],
  link: TakeoffRowSpaceLinkResolution,
): TakeoffRowSpaceLinkControl {
  if (source !== "measurements") return { visible: false, reason: null };
  if (link.eligible) {
    return {
      visible: true,
      enabled: true,
      spaceId: link.spaceId,
      action: link.spaceId ? "change" : "link",
    };
  }
  if (link.reason === "nonMeasurement" || link.reason === "missing") {
    return { visible: false, reason: link.reason };
  }
  return { visible: true, enabled: false, reason: link.reason };
}

export interface TakeoffSpaceLinkOption {
  spaceId: string;
  name: string;
  number: string | null;
  floor: string | null;
  kind: SpaceKind;
  /** Ancestor names from root to parent, using the existing tree order. */
  path: string[];
  current: boolean;
}

/**
 * Spaces available to the picker in existing tree order, with stable IDs and
 * ancestor context so duplicate names stay distinguishable without new rules.
 */
export function takeoffRowSpaceLinkOptions(
  project: Pick<Project, "spaces"> | null | undefined,
  currentSpaceId: string | null,
): TakeoffSpaceLinkOption[] {
  if (!project) return [];
  const path: string[] = [];
  return spaceTree(project.spaces).map(({ space, depth }) => {
    path.length = Math.max(0, depth);
    const option: TakeoffSpaceLinkOption = {
      spaceId: space.id,
      name: space.name,
      number: space.number?.trim() ? space.number.trim() : null,
      floor: space.floor?.trim() ? space.floor.trim() : null,
      kind: space.kind,
      path: [...path],
      current: Boolean(currentSpaceId) && space.id === currentSpaceId,
    };
    path.push(space.name);
    return option;
  });
}

export type TakeoffRowSpaceLinkRefusalReason =
  TakeoffRowSpaceLinkReason | SpaceProblemCode | "scheduleMissing" | "invalidTarget";

export type TakeoffRowSpaceLinkPlan =
  | {
      kind: "refused";
      reason: TakeoffRowSpaceLinkRefusalReason;
      ref: SelectionRef | null;
      pageId: PageId | null;
      spaceId: string | null;
    }
  | {
      kind: "noop";
      reason: "sameSpace" | "notLinked";
      ref: SelectionRef;
      pageId: PageId;
      spaceId: string | null;
    }
  | {
      kind: "link";
      ref: SelectionRef;
      pageId: PageId;
      spaceId: string;
      spaceName: string;
      previousSpaceId: string | null;
    }
  | {
      kind: "unlink";
      ref: SelectionRef;
      pageId: PageId;
      previousSpaceId: string;
    };

export interface TakeoffRowSpaceLinkInput {
  project: Project | null | undefined;
  scheduleId?: string | null;
  schedule?: ScheduleDefinition | null;
  view?: ResolvedScheduleView | Partial<ScheduleViewState> | null;
  result?: ScheduleResult | null;
  rowId: unknown;
  /** Stable target space ID, or null to remove the current link. */
  targetSpaceId: unknown;
}

const refused = (
  reason: TakeoffRowSpaceLinkRefusalReason,
  ref: SelectionRef | null = null,
  pageId: PageId | null = null,
  spaceId: string | null = null,
): TakeoffRowSpaceLinkPlan => ({ kind: "refused", reason, ref, pageId, spaceId });

function isResolvedView(value: unknown): value is ResolvedScheduleView {
  return Boolean(
    value &&
    typeof value === "object" &&
    "computeOptions" in value &&
    "effectiveGroupBy" in value &&
    "filterValues" in value,
  );
}

function resolveResult(
  project: Project,
  schedule: ScheduleDefinition,
  view: TakeoffRowSpaceLinkInput["view"],
  result: ScheduleResult | null | undefined,
): ScheduleResult {
  if (result && Array.isArray(result.rows)) return result;
  const resolved = isResolvedView(view)
    ? view
    : resolveScheduleView(project, schedule, view as Partial<ScheduleViewState> | null | undefined);
  return computeSchedule(project, schedule, resolved.computeOptions);
}

function resolveSchedule(
  project: Project,
  scheduleId: string | null | undefined,
  schedule: ScheduleDefinition | null | undefined,
): ScheduleDefinition | null {
  if (typeof scheduleId === "string" && scheduleId.trim()) {
    return project.schedules.find((entry) => entry.id === scheduleId) ?? null;
  }
  return schedule ?? null;
}

/**
 * Resolves the current row eligibility and target from the live project before
 * mutating. Same-space links and unlink-without-link are explicit no-ops;
 * grouped/locked/hidden/non-area rows, stale rows and missing spaces refuse.
 */
export function planTakeoffRowSpaceLink(input: TakeoffRowSpaceLinkInput): TakeoffRowSpaceLinkPlan {
  const { project } = input;
  if (!project) return refused("scheduleMissing");
  const schedule = resolveSchedule(project, input.scheduleId, input.schedule);
  if (!schedule) return refused("scheduleMissing");
  const result = resolveResult(project, schedule, input.view, input.result);
  const link = takeoffRowSpaceLinkEligibility({
    project,
    schedule,
    result,
    rowId: input.rowId,
  });
  if (!link.eligible) return refused(link.reason, link.ref, link.pageId, link.spaceId);

  if (input.targetSpaceId === null) {
    if (!link.spaceId) {
      return {
        kind: "noop",
        reason: "notLinked",
        ref: link.ref,
        pageId: link.pageId,
        spaceId: null,
      };
    }
    return {
      kind: "unlink",
      ref: link.ref,
      pageId: link.pageId,
      previousSpaceId: link.spaceId,
    };
  }
  if (
    typeof input.targetSpaceId !== "string" ||
    !input.targetSpaceId.trim() ||
    input.targetSpaceId !== input.targetSpaceId.trim()
  ) {
    return refused("invalidTarget", link.ref, link.pageId, link.spaceId);
  }
  const targetSpaceId = input.targetSpaceId;
  if (targetSpaceId === link.spaceId) {
    return {
      kind: "noop",
      reason: "sameSpace",
      ref: link.ref,
      pageId: link.pageId,
      spaceId: targetSpaceId,
    };
  }
  const problem = linkProblem(project, targetSpaceId, link.ref);
  if (problem) return refused(problem, link.ref, link.pageId, link.spaceId);
  const space = project.spaces.find((entry) => entry.id === targetSpaceId);
  return {
    kind: "link",
    ref: link.ref,
    pageId: link.pageId,
    spaceId: targetSpaceId,
    spaceName: space?.name.trim() || targetSpaceId,
    previousSpaceId: link.spaceId,
  };
}

/** Applies an already-resolved link/unlink plan to the project in place. */
export function applyTakeoffRowSpaceLinkPlan(
  project: Project,
  plan: Extract<TakeoffRowSpaceLinkPlan, { kind: "link" | "unlink" }>,
): boolean {
  if (plan.kind === "link") {
    return linkMeasurement(project, plan.spaceId, plan.ref).linked;
  }
  return unlinkMeasurement(project, plan.ref);
}

export interface TakeoffRowSpaceLinkApplyOutcome {
  plan: TakeoffRowSpaceLinkPlan;
  applied: boolean;
}

/**
 * Re-resolves against the supplied project and applies the mutation in place.
 * Used inside the caller's store mutation callback for stable-ID revalidation.
 */
export function applyTakeoffRowSpaceLink(
  project: Project,
  input: Omit<TakeoffRowSpaceLinkInput, "project">,
): TakeoffRowSpaceLinkApplyOutcome {
  const plan = planTakeoffRowSpaceLink({ ...input, project });
  if (plan.kind !== "link" && plan.kind !== "unlink") return { plan, applied: false };
  return { plan, applied: applyTakeoffRowSpaceLinkPlan(project, plan) };
}
