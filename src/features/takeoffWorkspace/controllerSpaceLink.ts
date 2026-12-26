import { t, type MessageKey } from "../../i18n";
import type { ScheduleViewState } from "../../model/scheduleView";
import type { TakeoffWorkspaceSessionState } from "./model/session";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import type { SpaceProblemCode } from "../spaces";
import {
  applyTakeoffRowSpaceLink,
  planTakeoffRowSpaceLink,
  type TakeoffRowSpaceLinkApplyOutcome,
  type TakeoffRowSpaceLinkRefusalReason,
} from "./model/underlagSpaceLink";

/**
 * Controller-side owner for the single conditional row-space-link mutation.
 * Pure validation lives in `model/underlagSpaceLink`; this helper re-plans
 * against the live project before and inside the mutation callback, keeps a
 * refusal from adding an empty undo step and reports localized feedback.
 */

export interface TakeoffRowSpaceLinkRequest {
  scheduleId: string;
  rowId: string;
  targetSpaceId: string | null;
  view?: ScheduleViewState | null;
}

const PROBLEM_KEYS: Record<SpaceProblemCode, MessageKey> = {
  missingSpaceName: "spaces.problem.missingName",
  invalidManualArea: "spaces.problem.manualArea",
  missingSpaceParent: "spaces.problem.parentMissing",
  spaceParentCycle: "spaces.problem.parentCycle",
  spaceNotFound: "spaces.problem.spaceNotFound",
  measurementNotFound: "spaces.problem.measurementNotFound",
  measurementNotArea: "spaces.problem.notArea",
  measurementLocked: "spaces.problem.locked",
};

const REASON_KEYS: Partial<Record<TakeoffRowSpaceLinkRefusalReason, MessageKey>> = {
  grouped: "takeoffWorkspace.inspector.spaceLink.reason.grouped",
  nonMeasurement: "takeoffWorkspace.inspector.spaceLink.reason.nonMeasurement",
  nonArea: "spaces.problem.notArea",
  locked: "spaces.problem.locked",
  hidden: "takeoffWorkspace.inspector.spaceLink.reason.hidden",
  missing: "takeoffWorkspace.inspector.spaceLink.reason.missing",
  other: "takeoffWorkspace.inspector.spaceLink.reason.other",
  scheduleMissing: "takeoffWorkspace.inspector.spaceLink.reason.other",
  invalidTarget: "takeoffWorkspace.inspector.spaceLink.reason.other",
};

function refusalText(reason: TakeoffRowSpaceLinkRefusalReason): string {
  const key = REASON_KEYS[reason] ?? PROBLEM_KEYS[reason as SpaceProblemCode];
  return t(key ?? "takeoffWorkspace.inspector.spaceLink.reason.other");
}

/** Shell callback factory reading the live session view at click time. */
export function takeoffRowSpaceLinkHandler(
  getState: () => TakeoffWorkspaceSessionState,
): (scheduleId: string, rowId: string, targetSpaceId: string | null) => boolean {
  return (scheduleId, rowId, targetSpaceId) => {
    const view = getState().scheduleViews[scheduleId];
    return runTakeoffRowSpaceLink({ scheduleId, rowId, targetSpaceId, view });
  };
}

/**
 * Applies one link/move/unlink choice with stable-ID revalidation. Returns
 * true only when the project changed; no-ops and refusals never call
 * `store.mutateIfChanged` with a write, so they add no undo step.
 */
export function runTakeoffRowSpaceLink(request: TakeoffRowSpaceLinkRequest): boolean {
  const current = store.project;
  if (!current || store.readOnly) return false;
  const input = {
    scheduleId: request.scheduleId,
    view: request.view ?? null,
    rowId: request.rowId,
    targetSpaceId: request.targetSpaceId,
  };
  const before = planTakeoffRowSpaceLink({ project: current, ...input });
  if (before.kind === "noop") return false;
  if (before.kind === "refused") {
    toast(refusalText(before.reason), "warning");
    return false;
  }
  const holder: { outcome: TakeoffRowSpaceLinkApplyOutcome | null } = { outcome: null };
  const changed = store.mutateIfChanged((project) => {
    const result = applyTakeoffRowSpaceLink(project, input);
    holder.outcome = result;
    return result.applied;
  }, "change");
  const applied = holder.outcome;
  if (!changed || !applied || !applied.applied) {
    if (applied?.plan.kind === "refused") {
      toast(refusalText(applied.plan.reason), "warning");
    }
    return false;
  }
  if (applied.plan.kind === "link") {
    toast(
      t("takeoffWorkspace.inspector.spaceLink.linked", { name: applied.plan.spaceName }),
      "success",
    );
  } else {
    toast(t("takeoffWorkspace.inspector.spaceLink.unlinked"), "success");
  }
  return true;
}
