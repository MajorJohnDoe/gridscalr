import { t } from "../../i18n";
import type { Project, SelectionRef, Space } from "../../model/types";
import { store } from "../../state/store";
import type { ChangeReason } from "../../state/types";
import {
  applySpaceDraft,
  createPendingRooms,
  linkSpaceSelection,
  moveSpace,
  unlinkSpaceSelection,
  type SpaceDraft,
  type SpaceDraftApplyResult,
  type SpaceMeasurement,
} from "../spaces";
import {
  confirmSpaceDelete,
  requestSpaceDelete,
  cancelSpaceDelete,
} from "./controllerSpacesDelete";
import {
  runTakeoffSpaceInspectorLink,
  runTakeoffSpaceInspectorUnlink,
} from "./controllerSpacesInspector";
import { takeoffSpaceInspector, type TakeoffSpaceInspectorLink } from "./model/spaceInspector";
import {
  cancelSpaceForm,
  clearSpacesSession,
  createSpacesSession,
  finishSavedSpace,
  resetSpacesSession,
  revealSpaceTarget,
  selectSpaceRow,
  spacesCenterState,
  spacesProjectIdentity,
  spacesRailState,
  startNewSpaceDraft,
  syncSpacesSelection,
} from "./controllerSpacesSession";
import type { SpacesRenderState } from "./ui/spaces";
import type { SpacesCenterRenderState } from "./ui/spacesCenter";
import type { SpacesInspectorRenderState } from "./ui/spacesInspector";
import type { SpacesRailRenderState } from "./ui/spacesRail";
import type { SpaceRowFocusPart } from "./ui/spacesTreeRow";

/**
 * Controller/session owner for Utrymmen: session-only search, expansion,
 * selection and draft, one caller-owned mutation per action, project-identity
 * reset and deep-link reveal. DOM lives in `ui/spaces*`.
 */

export interface SpacesControllerUi {
  renderRail: (state: SpacesRailRenderState) => void;
  renderForm: (state: SpacesCenterRenderState) => void;
  renderConfirm: (state: SpacesCenterRenderState, focus?: boolean) => void;
  renderInspector: (state: SpacesInspectorRenderState) => void;
  focusRow: (spaceId: string, part?: SpaceRowFocusPart) => boolean;
  scrollRow: (spaceId: string) => void;
  focusSearch: () => void;
  focusName: () => void;
  focusHeading: () => void;
  announce: (text: string) => void;
}

export interface SpacesControllerOptions {
  navigateToItem?: (pageId: string, layerId: string, itemId: string) => void;
  openProperties?: (pageId: string, layerId: string, itemId: string) => void;
  reasonId?: string;
}

export interface SpacesController {
  setSearch: (query: string) => void;
  newSpace: () => void;
  roomText: () => void;
  clearSearch: () => void;
  selectSpace: (spaceId: string) => void;
  toggleExpanded: (spaceId: string) => void;
  moveSpace: (spaceId: string, direction: -1 | 1) => void;
  linkSelected: (space: Space) => void;
  unlinkSelected: (space: Space) => void;
  revealMeasurement: (measurement: SpaceMeasurement) => void;
  linkInspector: (spaceId: string, ref: SelectionRef) => boolean;
  unlinkInspector: (spaceId: string, ref: SelectionRef) => boolean;
  revealInspectorLink: (link: TakeoffSpaceInspectorLink) => void;
  openInspectorLinkProperties: (link: TakeoffSpaceInspectorLink) => void;
  requestDelete: (spaceId: string) => void;
  confirmDelete: (space: Space) => void;
  cancelDelete: (spaceId: string) => void;
  saveDraft: (draft: SpaceDraft) => SpaceDraftApplyResult;
  saved: () => void;
  cancelForm: () => void;
  render: (state: SpacesRenderState) => void;
  dispose: () => void;
}

export function createSpacesController(
  ui: SpacesControllerUi,
  options: SpacesControllerOptions = {},
): SpacesController {
  const session = createSpacesSession(store.project);
  session.renderedReadOnly = store.readOnly;
  let disposed = false;
  let suppressStore = false;
  let lastSavedSpace: Space | undefined;

  function withSuppressed<T>(action: () => T): T {
    suppressStore = true;
    try {
      return action();
    } finally {
      suppressStore = false;
    }
  }

  function syncSelection(project: Project): void {
    syncSpacesSelection(session, project);
  }

  function renderRail(): void {
    if (disposed || !store.project) return;
    ui.renderRail(spacesRailState(session, store.project, options.reasonId));
  }

  function renderForm(): void {
    if (disposed || !store.project) return;
    ui.renderForm(spacesCenterState(session, store.project, options.reasonId));
  }

  function renderConfirm(focus = false): void {
    if (disposed || !store.project) return;
    ui.renderConfirm(spacesCenterState(session, store.project, options.reasonId), focus);
  }

  function renderInspector(): void {
    if (disposed || !store.project) return;
    const newDraft = Boolean(session.draft && session.draft.id === undefined);
    const spaceId = newDraft ? null : (session.draft?.id ?? session.selectedId);
    const model = spaceId ? takeoffSpaceInspector(store.project, spaceId) : null;
    const state: SpacesInspectorRenderState = {
      model,
      newDraft,
      zeroSpaces: store.project.spaces.length === 0,
      readOnly: store.readOnly,
      ...(options.reasonId ? { reasonId: options.reasonId } : {}),
    };
    ui.renderInspector(state);
  }

  function renderAll(): void {
    if (disposed) return;
    renderRail();
    renderForm();
    renderConfirm(false);
    renderInspector();
  }

  function announceSelected(space: Space): void {
    ui.announce(t("takeoffWorkspace.spaces.selectedAnnounce", { name: space.name }));
  }

  const formUi = {
    renderRail,
    renderAll,
    renderForm,
    renderConfirm,
    focusRow: (spaceId: string, part?: SpaceRowFocusPart) => ui.focusRow(spaceId, part),
    scrollRow: (spaceId: string) => ui.scrollRow(spaceId),
    focusHeading: ui.focusHeading,
    focusName: ui.focusName,
    announceSelected,
  };
  const deleteDeps = {
    setSuppressStore: (value: boolean) => {
      suppressStore = value;
    },
    syncSelection,
    renderAll,
    renderConfirm,
    focusRow: (spaceId: string, part?: SpaceRowFocusPart) => ui.focusRow(spaceId, part),
    focusHeading: ui.focusHeading,
  };

  function selectSpace(spaceId: string): void {
    const project = store.project;
    if (project) selectSpaceRow(session, project, spaceId, formUi);
  }

  function revealTarget(focusId: string): void {
    const project = store.project;
    if (project) revealSpaceTarget(session, project, focusId, formUi);
  }

  function newSpace(): void {
    if (store.readOnly) return;
    const project = store.project;
    if (project) startNewSpaceDraft(session, project, formUi);
  }

  function roomText(): void {
    if (store.readOnly) return;
    const result = withSuppressed(() => createPendingRooms());
    if (result.created > 0) {
      session.search = "";
      if (store.project) syncSelection(store.project);
      renderAll();
      if (session.selectedId) ui.focusRow(session.selectedId, "select");
    } else {
      renderRail();
    }
  }

  function moveSpaceBy(spaceId: string, direction: -1 | 1): void {
    if (store.readOnly) return;
    let moved = false;
    withSuppressed(() => {
      moved = store.mutateIfChanged((current) => {
        moved = moveSpace(current.spaces, spaceId, direction);
        return moved;
      }, "change");
    });
    if (moved) renderRail();
    ui.focusRow(spaceId, "select");
  }

  function saved(): void {
    const project = store.project;
    const savedSpace = lastSavedSpace;
    lastSavedSpace = undefined;
    if (!project) return;
    const wasNew = session.draft?.id === undefined;
    if (!savedSpace) {
      syncSelection(project);
      renderAll();
      return;
    }
    finishSavedSpace(session, project, savedSpace, wasNew, formUi);
  }

  function cancelForm(): void {
    const project = store.project;
    if (project) cancelSpaceForm(session, project, formUi);
  }

  function onStoreChange(reason: ChangeReason): void {
    if (disposed || suppressStore) return;
    const project = store.project;
    if (!project) {
      clearSpacesSession(session);
      return;
    }
    const identity = spacesProjectIdentity(project);
    if (identity !== session.currentIdentity) {
      session.currentIdentity = identity;
      session.renderedReadOnly = store.readOnly;
      resetSpacesSession(session, project);
      renderAll();
      return;
    }
    const readOnlyChanged = session.renderedReadOnly !== store.readOnly;
    session.renderedReadOnly = store.readOnly;
    if (
      !readOnlyChanged &&
      reason !== "selection" &&
      reason !== "change" &&
      reason !== "layers" &&
      reason !== "undo" &&
      reason !== "project"
    ) {
      return;
    }
    if (session.confirmDeleteId && !project.spaces.some((s) => s.id === session.confirmDeleteId)) {
      session.confirmDeleteId = null;
    }
    const draftBefore = session.draft;
    const selectedBefore = session.selectedId;
    syncSelection(project);
    if (readOnlyChanged || session.draft !== draftBefore || selectedBefore !== session.selectedId) {
      renderAll();
      return;
    }
    renderRail();
    renderConfirm(false);
    renderInspector();
  }

  const unsubscribe = store.subscribe(onStoreChange);
  renderAll();

  return {
    setSearch: (query) => {
      session.search = query;
      renderRail();
    },
    newSpace,
    roomText,
    clearSearch: () => {
      session.search = "";
      renderRail();
      ui.focusSearch();
    },
    selectSpace,
    toggleExpanded: (spaceId) => {
      session.expanded = new Set(session.expanded);
      if (session.expanded.has(spaceId)) session.expanded.delete(spaceId);
      else session.expanded.add(spaceId);
      renderRail();
    },
    moveSpace: moveSpaceBy,
    linkSelected: (space) => {
      if (store.readOnly) return;
      if (withSuppressed(() => linkSpaceSelection(space))) {
        renderRail();
        renderConfirm(false);
        renderInspector();
      }
    },
    unlinkSelected: (space) => {
      if (store.readOnly) return;
      if (withSuppressed(() => unlinkSpaceSelection(space))) {
        renderRail();
        renderConfirm(false);
        renderInspector();
      }
    },
    revealMeasurement: (measurement) =>
      options.navigateToItem?.(measurement.pageId, measurement.layerId, measurement.itemId),
    linkInspector: (spaceId, ref) => runTakeoffSpaceInspectorLink(spaceId, ref),
    unlinkInspector: (spaceId, ref) => runTakeoffSpaceInspectorUnlink(spaceId, ref),
    revealInspectorLink: (link) =>
      options.navigateToItem?.(link.pageId, link.ref.layerId, link.ref.itemId),
    openInspectorLinkProperties: (link) =>
      options.openProperties?.(link.pageId, link.ref.layerId, link.ref.itemId),
    requestDelete: (spaceId) => requestSpaceDelete(session, spaceId, deleteDeps),
    confirmDelete: (space) => confirmSpaceDelete(session, space, deleteDeps),
    cancelDelete: (spaceId) => cancelSpaceDelete(session, spaceId, deleteDeps),
    saveDraft: (nextDraft) => {
      const result = withSuppressed(() => applySpaceDraft(nextDraft));
      // View-only/refused saves are explicit non-success results, never a saved space.
      lastSavedSpace = result.applied && !result.failure ? result.space : undefined;
      return result;
    },
    saved,
    cancelForm,
    render: (state) => {
      if (disposed || !state.active) return;
      if (state.target?.view === "spaces" && state.target.focusId) {
        revealTarget(state.target.focusId);
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      unsubscribe();
    },
  };
}
