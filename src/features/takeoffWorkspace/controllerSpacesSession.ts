import { t } from "../../i18n";
import type { Project, Space } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import {
  emptySpaceDraft,
  linkableSelection,
  spaceAreas,
  spaceDraftFor,
  spaceKindLabel,
  type SpaceDraft,
} from "../spaces";
import {
  defaultExpandedSpaceIds,
  defaultSelectedSpaceId,
  expandSpaceAncestors,
  newSpaceDraftContext,
  resolveSpaceSelection,
  SPACE_DRAFT_TREE_ID,
  spaceTreeAncestorIds,
  visibleSpaceTree,
} from "./model/spaces";
import type { SpacesCenterRenderState } from "./ui/spacesCenter";
import type { SpacesRailRenderState } from "./ui/spacesRail";
import type { SpaceRowFocusPart } from "./ui/spacesTreeRow";

/**
 * Session-only state for the Utrymmen workspace view: search, tree expansion,
 * selection, draft and delete confirmation. Resets on project identity change.
 */
export interface SpacesSession {
  search: string;
  expanded: Set<string>;
  selectedId: string | null;
  draft: SpaceDraft | null;
  /** Snapshot of the last stored-backed draft; detects unsaved edits. */
  draftBaseline: string;
  confirmDeleteId: string | null;
  currentIdentity: string;
  renderedReadOnly: boolean;
}

function draftKey(draft: SpaceDraft | null): string {
  return draft ? JSON.stringify(draft) : "";
}

function adoptStoredDraft(session: SpacesSession, space: Space | undefined): void {
  session.draft = space ? spaceDraftFor(space) : null;
  session.draftBaseline = draftKey(session.draft);
}

export function spacesProjectIdentity(project: Project | null): string {
  const docs = project?.documents ?? [];
  const hashes = docs.map((document) => document.sha256 ?? "");
  return project?.id ? `${project.id}\u0000${hashes.join("+")}` : "";
}

export function createSpacesSession(project: Project | null): SpacesSession {
  const session: SpacesSession = {
    search: "",
    expanded: new Set(),
    selectedId: null,
    draft: null,
    draftBaseline: "",
    confirmDeleteId: null,
    currentIdentity: spacesProjectIdentity(project),
    renderedReadOnly: false,
  };
  if (project) resetSpacesSession(session, project);
  return session;
}

export function resetSpacesSession(session: SpacesSession, project: Project): void {
  session.search = "";
  session.expanded = defaultExpandedSpaceIds(project.spaces);
  session.selectedId = defaultSelectedSpaceId(project.spaces);
  const space = session.selectedId
    ? project.spaces.find((entry) => entry.id === session.selectedId)
    : undefined;
  adoptStoredDraft(session, space);
  session.confirmDeleteId = null;
}

export function clearSpacesSession(session: SpacesSession): void {
  session.search = "";
  session.expanded = new Set();
  session.selectedId = null;
  session.draft = null;
  session.draftBaseline = "";
  session.confirmDeleteId = null;
  session.currentIdentity = "";
}

/** Keeps a live draft, or re-resolves selection and draft deterministically. */
export function syncSpacesSelection(session: SpacesSession, project: Project): void {
  const selected = session.draft?.id
    ? project.spaces.find((space) => space.id === session.draft?.id)
    : undefined;
  if (session.draft?.id && !selected) {
    session.draft = null;
    session.draftBaseline = "";
  } else if (selected && session.draft) {
    // Refresh a clean stored draft after undo/external change; keep user edits.
    if (session.draftBaseline === draftKey(session.draft)) {
      const fresh = spaceDraftFor(selected);
      if (draftKey(fresh) !== session.draftBaseline) adoptStoredDraft(session, selected);
    }
  }
  if (!session.draft) {
    const next = resolveSpaceSelection(project.spaces, session.selectedId);
    session.selectedId = next;
    const space = next ? project.spaces.find((entry) => entry.id === next) : undefined;
    adoptStoredDraft(session, space);
  } else if (session.draft.id) {
    session.selectedId = session.draft.id;
  } else {
    session.selectedId = resolveSpaceSelection(project.spaces, session.selectedId);
  }
}

export function spacesRailState(
  session: SpacesSession,
  project: Project,
  reasonId?: string,
): SpacesRailRenderState {
  return {
    project,
    areas: spaceAreas(project),
    query: session.search,
    expanded: session.expanded,
    selectedSpaceId: session.selectedId,
    draft: session.draft,
    readOnly: store.readOnly,
    ...(reasonId ? { reasonId } : {}),
    selectedAreaCount: linkableSelection(project, store.ui.selection).length,
  };
}

export function spacesCenterState(
  session: SpacesSession,
  project: Project,
  reasonId?: string,
): SpacesCenterRenderState {
  return {
    project,
    draft: session.draft,
    confirmSpaceId: session.confirmDeleteId,
    readOnly: store.readOnly,
    ...(reasonId ? { reasonId } : {}),
  };
}

export interface SpacesFormUi {
  renderRail: () => void;
  renderAll: () => void;
  renderForm: () => void;
  renderConfirm: (focus?: boolean) => void;
  focusRow: (spaceId: string, part?: SpaceRowFocusPart) => boolean;
  scrollRow: (spaceId: string) => void;
  focusHeading: () => void;
  focusName: () => void;
  announceSelected: (space: Space) => void;
}

export function selectSpaceRow(
  session: SpacesSession,
  project: Project,
  spaceId: string,
  ui: SpacesFormUi,
): void {
  if (spaceId === SPACE_DRAFT_TREE_ID) {
    ui.focusName();
    return;
  }
  const space = project.spaces.find((entry) => entry.id === spaceId);
  if (!space || session.draft?.id === spaceId) return;
  session.selectedId = spaceId;
  adoptStoredDraft(session, space);
  session.confirmDeleteId = null;
  session.expanded = expandSpaceAncestors(session.expanded, project.spaces, spaceId);
  ui.renderAll();
  ui.focusRow(spaceId, "select");
  ui.announceSelected(space);
}

export function revealSpaceTarget(
  session: SpacesSession,
  project: Project,
  focusId: string,
  ui: SpacesFormUi,
): void {
  const space = project.spaces.find((entry) => entry.id === focusId);
  if (!space) return;
  if (session.search.trim()) {
    const visible = visibleSpaceTree(project.spaces, {
      query: session.search,
      expanded: session.expanded,
      kindLabel: spaceKindLabel,
    });
    if (!visible.some((row) => row.space.id === focusId)) session.search = "";
  }
  session.expanded = expandSpaceAncestors(session.expanded, project.spaces, focusId);
  const keepDraft = session.draft?.id === focusId;
  session.selectedId = focusId;
  if (!keepDraft) adoptStoredDraft(session, space);
  session.confirmDeleteId = null;
  if (keepDraft) {
    ui.renderRail();
    ui.renderConfirm(false);
  } else {
    ui.renderAll();
  }
  ui.scrollRow(focusId);
  ui.focusRow(focusId, "select");
  ui.announceSelected(space);
}

export function startNewSpaceDraft(
  session: SpacesSession,
  project: Project,
  ui: SpacesFormUi,
): void {
  const context = newSpaceDraftContext(project.spaces, session.selectedId ?? session.draft?.id);
  session.draft = emptySpaceDraft(project.spaces, context);
  session.draftBaseline = draftKey(session.draft);
  session.selectedId = resolveSpaceSelection(project.spaces, session.selectedId);
  session.search = "";
  session.expanded = new Set(session.expanded);
  if (context.parentId) {
    session.expanded.add(context.parentId);
    session.expanded = expandSpaceAncestors(session.expanded, project.spaces, context.parentId);
  }
  session.confirmDeleteId = null;
  ui.renderAll();
  ui.focusName();
}

export function finishSavedSpace(
  session: SpacesSession,
  project: Project,
  savedSpace: Space,
  wasNew: boolean,
  ui: SpacesFormUi,
): void {
  session.selectedId = savedSpace.id;
  adoptStoredDraft(session, savedSpace);
  session.search = "";
  session.expanded = new Set(session.expanded);
  for (const id of spaceTreeAncestorIds(project.spaces, savedSpace.id)) {
    session.expanded.add(id);
  }
  if (savedSpace.parentId) session.expanded.add(savedSpace.parentId);
  toast(t(wasNew ? "spaces.created" : "spaces.updated", { name: savedSpace.name }), "success");
  ui.renderAll();
  if (!ui.focusRow(savedSpace.id, "select")) ui.focusHeading();
  ui.announceSelected(savedSpace);
}

export function cancelSpaceForm(session: SpacesSession, project: Project, ui: SpacesFormUi): void {
  if (session.draft?.id !== undefined) {
    const space = project.spaces.find((entry) => entry.id === session.draft?.id);
    if (space) {
      adoptStoredDraft(session, space);
      session.selectedId = space.id;
      ui.renderForm();
      ui.renderConfirm(false);
      ui.focusRow(space.id, "select");
      return;
    }
  }
  session.draft = null;
  session.draftBaseline = "";
  syncSpacesSelection(session, project);
  ui.renderAll();
  if (session.selectedId) ui.focusRow(session.selectedId, "select");
  else ui.focusHeading();
}
