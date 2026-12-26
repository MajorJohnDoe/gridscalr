import { t } from "../../i18n";
import type { Project, Space } from "../../model/types";
import { store } from "../../state/store";
import { revalidateTargetNow } from "../../ui/dialogs";
import { toast } from "../../ui/toast";
import { deleteSpace } from "../spaces";
import type { SpacesSession } from "./controllerSpacesSession";
import type { SpaceRowFocusPart } from "./ui/spacesTreeRow";

/**
 * Utrymmen row/center delete flow: inline confirmation, child block, stable-ID
 * revalidation before one caller-owned mutation, and focus recovery.
 */
export interface SpacesDeleteDeps {
  setSuppressStore: (value: boolean) => void;
  syncSelection: (project: Project) => void;
  renderAll: () => void;
  renderConfirm: (focus?: boolean) => void;
  focusRow: (spaceId: string, part?: SpaceRowFocusPart) => void;
  focusHeading: () => void;
}

export function requestSpaceDelete(
  session: SpacesSession,
  spaceId: string,
  deps: SpacesDeleteDeps,
): void {
  if (store.readOnly) return;
  const project = store.project;
  if (!project?.spaces.some((space) => space.id === spaceId)) return;
  session.confirmDeleteId = spaceId;
  deps.renderConfirm(true);
}

export function cancelSpaceDelete(
  session: SpacesSession,
  spaceId: string,
  deps: SpacesDeleteDeps,
): void {
  session.confirmDeleteId = null;
  deps.renderConfirm(false);
  deps.focusRow(spaceId, "select");
}

export function confirmSpaceDelete(
  session: SpacesSession,
  space: Space,
  deps: SpacesDeleteDeps,
): void {
  if (store.readOnly) return;
  const project = store.project;
  if (!project) return;
  const children = project.spaces.filter(
    (entry) => entry.id !== space.id && (entry.parentId ?? "") === space.id,
  ).length;
  if (children > 0) {
    session.confirmDeleteId = null;
    deps.renderConfirm(false);
    toast(t("spaces.deleteHasChildren"), "info");
    return;
  }
  const problem = revalidateTargetNow({
    kind: "space",
    id: space.id,
    name: space.name,
    resolve: () => (store.project?.spaces.some((entry) => entry.id === space.id) ? space.id : null),
  });
  if (problem) {
    session.confirmDeleteId = null;
    deps.renderConfirm(false);
    toast(problem, "warning");
    return;
  }
  let removed = false;
  let cleared = 0;
  deps.setSuppressStore(true);
  try {
    store.mutate((current) => {
      const result = deleteSpace(current, space.id);
      removed = result.removed;
      cleared = result.clearedMeasurements;
    }, "change");
  } finally {
    deps.setSuppressStore(false);
  }
  session.confirmDeleteId = null;
  if (!removed) {
    toast(t("spaces.deleteHasChildren"), "info");
    deps.renderAll();
    return;
  }
  if (session.draft?.id === space.id) {
    session.draft = null;
    session.draftBaseline = "";
  }
  const next = store.project;
  if (next) deps.syncSelection(next);
  toast(t("spaces.deleteDone", { name: space.name, count: cleared }), "info");
  deps.renderAll();
  if (session.selectedId) deps.focusRow(session.selectedId, "select");
  else deps.focusHeading();
}
