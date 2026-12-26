import { t } from "../../i18n";
import { findItem } from "../../model/layers";
import type { SelectionRef } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import {
  linkMeasurement,
  linkProblem,
  spaceProblemText,
  unlinkMeasurement,
  type SpaceProblemCode,
} from "../spaces";

/** One-mutation link/move/unlink for the Utrymmen inspector with stable-id revalidation. */

type InspectorOutcome =
  | { kind: "linked"; moved: boolean; spaceName: string }
  | { kind: "unlinked" }
  | { kind: "refused"; reason: SpaceProblemCode }
  | { kind: "noop"; reason: "sameSpace" | "notLinked" }
  | { kind: "viewOnly" };

type InspectorMode = "link" | "unlink";

function validRef(ref: SelectionRef | null | undefined): ref is SelectionRef {
  return Boolean(
    ref &&
    typeof ref.layerId === "string" &&
    ref.layerId.trim() &&
    typeof ref.itemId === "string" &&
    ref.itemId.trim(),
  );
}

function report(outcome: InspectorOutcome): void {
  if (outcome.kind === "viewOnly") return;
  if (outcome.kind === "linked") {
    const key = outcome.moved
      ? "takeoffWorkspace.spaces.inspector.moved"
      : "takeoffWorkspace.inspector.spaceLink.linked";
    toast(t(key, { name: outcome.spaceName }), "success");
    return;
  }
  if (outcome.kind === "unlinked") {
    toast(t("takeoffWorkspace.inspector.spaceLink.unlinked"), "success");
    return;
  }
  if (outcome.kind === "refused") {
    toast(spaceProblemText(outcome.reason), "warning");
    return;
  }
  const key =
    outcome.reason === "sameSpace"
      ? "takeoffWorkspace.spaces.inspector.alreadyLinked"
      : "takeoffWorkspace.spaces.inspector.notLinked";
  toast(t(key), "info");
}

function runInspectorChange(
  spaceId: string,
  ref: SelectionRef | null | undefined,
  mode: InspectorMode,
): boolean {
  if (store.readOnly) return false;
  const targetSpaceId = typeof spaceId === "string" ? spaceId.trim() : "";
  if (!targetSpaceId || !validRef(ref)) {
    toast(spaceProblemText(targetSpaceId ? "measurementNotFound" : "spaceNotFound"), "warning");
    return false;
  }
  if (!store.project) return false;
  const holder: { outcome: InspectorOutcome | null } = { outcome: null };
  const changed = store.mutateIfChanged((project) => {
    const refuse = (reason: SpaceProblemCode): false => {
      holder.outcome = { kind: "refused", reason };
      return false;
    };
    const noop = (reason: "sameSpace" | "notLinked"): false => {
      holder.outcome = { kind: "noop", reason };
      return false;
    };
    if (store.readOnly) {
      holder.outcome = { kind: "viewOnly" };
      return false;
    }
    if (!project.spaces.some((space) => space.id === targetSpaceId)) {
      return refuse("spaceNotFound");
    }
    const found = findItem(project, ref.itemId);
    if (!found || found.layer.id !== ref.layerId) return refuse("measurementNotFound");
    if (mode === "unlink") {
      if (found.item.spaceId !== targetSpaceId) return noop("notLinked");
      if (!unlinkMeasurement(project, ref)) return refuse("measurementNotFound");
      holder.outcome = { kind: "unlinked" };
      return true;
    }
    if (found.item.spaceId === targetSpaceId) return noop("sameSpace");
    const previousSpaceId = found.item.spaceId;
    const problem = linkProblem(project, targetSpaceId, ref);
    if (problem) return refuse(problem);
    if (!linkMeasurement(project, targetSpaceId, ref).linked) {
      return refuse("measurementNotFound");
    }
    const space = project.spaces.find((entry) => entry.id === targetSpaceId);
    holder.outcome = {
      kind: "linked",
      moved: Boolean(previousSpaceId),
      spaceName: space?.name.trim() || targetSpaceId,
    };
    return true;
  }, "change");
  const outcome = holder.outcome;
  if (outcome) report(outcome);
  return changed && Boolean(outcome && (outcome.kind === "linked" || outcome.kind === "unlinked"));
}

/** Links or moves one area measurement to a space in one undo step. */
export function runTakeoffSpaceInspectorLink(
  spaceId: string,
  ref: SelectionRef | null | undefined,
): boolean {
  return runInspectorChange(spaceId, ref, "link");
}

/** Unlinks one linked measurement from the space only while it is still linked there. */
export function runTakeoffSpaceInspectorUnlink(
  spaceId: string,
  ref: SelectionRef | null | undefined,
): boolean {
  return runInspectorChange(spaceId, ref, "unlink");
}
