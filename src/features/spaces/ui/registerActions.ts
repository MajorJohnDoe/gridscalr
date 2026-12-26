import { t } from "../../../i18n";
import type { Space } from "../../../model/types";
import type { SpaceDraft, SpaceProblem, SpaceProblemCode } from "../model";
import { store } from "../../../state/store";
import { toast } from "../../../ui/toast";
import {
  createRoomsFromText,
  createSpace,
  linkMeasurements,
  linkProblem,
  linkableSelection,
  roomTextCandidates,
  spaceMeasurements,
  unlinkMeasurement,
  updateSpace,
  validateSpaceDraft,
} from "../model";
import { spaceProblemText } from "./messages";

export type RoomTextResult = { pending: number; created: number; skipped: number };
export function createPendingRooms(): RoomTextResult {
  const project = store.project;
  if (!project || store.readOnly) return { pending: 0, created: 0, skipped: 0 };
  const pending = roomTextCandidates(project).filter((candidate) => !candidate.existing);
  if (!pending.length) {
    toast(t("spaces.roomTextNone"), "info");
    return { pending: 0, created: 0, skipped: 0 };
  }
  let created = 0;
  let skipped = 0;
  store.mutate((current) => {
    const result = createRoomsFromText(
      current,
      pending.map((candidate) => candidate.room),
    );
    created = result.created.length;
    skipped = result.skipped.length;
  }, "change");
  if (!created) {
    toast(t("spaces.roomTextNone"), "info");
    return { pending: pending.length, created: 0, skipped };
  }
  toast(t("spaces.roomTextCreated", { count: created }), "success");
  if (skipped) toast(t("spaces.roomTextSkipped", { count: skipped }), "info");
  return { pending: pending.length, created, skipped };
}
export function linkSpaceSelection(space: Space): boolean {
  const current = store.project;
  if (!current || store.readOnly) return false;
  const refs = linkableSelection(current, store.ui.selection);
  if (!refs.length) {
    toast(t("spaces.linkNone"), "info");
    return false;
  }
  const problems: SpaceProblemCode[] = [];
  const ready = refs.filter((ref) => {
    const problem = linkProblem(current, space.id, ref);
    if (problem && !problems.includes(problem)) problems.push(problem);
    return !problem;
  });
  // A refused selection must not add an empty undo step.
  if (!ready.length) {
    for (const code of problems) toast(spaceProblemText(code), "warning");
    return false;
  }
  let linked = 0;
  store.mutate((project) => {
    linked = linkMeasurements(project, space.id, ready).linked;
  }, "change");
  toast(t("spaces.linkDone", { count: linked }), "success");
  for (const code of problems) toast(spaceProblemText(code), "warning");
  return linked > 0;
}
export function unlinkSpaceSelection(space: Space): boolean {
  const current = store.project;
  if (!current || store.readOnly) return false;
  const linkedIds = new Set(
    (spaceMeasurements(current).get(space.id) ?? []).map((entry) => entry.itemId),
  );
  const refs = linkableSelection(current, store.ui.selection).filter((ref) =>
    linkedIds.has(ref.itemId),
  );
  if (!refs.length) {
    toast(t("spaces.unlinkNone"), "info");
    return false;
  }
  let unlinked = 0;
  store.mutate((project) => {
    for (const ref of refs) if (unlinkMeasurement(project, ref)) unlinked += 1;
  }, "change");
  if (!unlinked) {
    toast(t("spaces.unlinkNone"), "info");
    return false;
  }
  toast(t("spaces.unlinkDone", { count: unlinked }), "success");
  return true;
}
export type SpaceDraftApplyFailure = "viewOnly";

export interface SpaceDraftApplyResult {
  /** True only when this call created or updated a space. */
  applied: boolean;
  failure?: SpaceDraftApplyFailure;
  problems: SpaceProblem[];
  /** Created or updated space when the draft was applied. */
  space?: Space;
}

/**
 * Validates and applies one space draft in a single caller-owned mutation.
 * An existing space is revalidated by stable id before anything is written, so
 * a stale draft never adds an empty undo step or writes to a deleted entity.
 * View-only is refused explicitly and never looks like a successful no-op.
 */
export function applySpaceDraft(draft: SpaceDraft): SpaceDraftApplyResult {
  const current = store.project;
  if (!current) return { applied: false, problems: [{ code: "spaceNotFound" }] };
  if (store.readOnly) return { applied: false, failure: "viewOnly", problems: [] };
  if (draft.id && !current.spaces.some((space) => space.id === draft.id)) {
    return { applied: false, problems: [{ code: "spaceNotFound" }] };
  }
  // A rejected save must not create an undo step or mark the project dirty.
  const problems = validateSpaceDraft(current, draft);
  if (problems.length) return { applied: false, problems };
  let appliedProblems: SpaceProblem[] = [];
  let space: Space | undefined;
  store.mutate((project) => {
    const result = draft.id ? updateSpace(project, draft) : createSpace(project, draft);
    appliedProblems = result.problems;
    space = result.space;
  }, "change");
  return {
    applied: Boolean(space) && appliedProblems.length === 0,
    problems: appliedProblems,
    ...(space ? { space } : {}),
  };
}

export function saveSpaceDraft(draft: SpaceDraft): SpaceProblem[] {
  return applySpaceDraft(draft).problems;
}
