import {
  DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
  DEFAULT_TAKEOFF_WORKSPACE_VIEW,
  isTakeoffDefinitionsSection,
  isTakeoffWorkspaceView,
  normalizeTakeoffWorkspaceTarget,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceTarget,
  type TakeoffWorkspaceView,
} from "./navigation";

/**
 * Pure session state for workspace navigation and selection. Nothing here is
 * persisted: the workspace resets its view, section and selection whenever the
 * project identity changes. The workspace controller owns the single mutable
 * instance and side effects.
 */

export interface TakeoffWorkspaceSessionState {
  /** Project identity the session belongs to; empty before a project is shown. */
  projectIdentity: string;
  /** Active tab: a primary view or the secondary Definitioner area. */
  view: TakeoffWorkspaceView;
  /** Last chosen Definitioner section; preserved across primary-view switches. */
  definitionsSection: TakeoffDefinitionsSection;
  /** Selected saved schedule in Mängdscheman, by stable id. */
  selectedScheduleId: string | null;
  /** Selected row ids in the active view, in selection order. */
  selectedRowIds: string[];
}

/** The minimum project shape needed to derive the session identity key. */
export interface TakeoffWorkspaceProjectIdentitySource {
  id?: string | null;
  documents?: ReadonlyArray<{ sha256?: string | null }> | null;
}

/**
 * Derives the session identity from the project id and its document hashes,
 * matching the existing quantities panel identity rule. A replaced source
 * therefore resets the session just like opening another project.
 */
export function takeoffWorkspaceProjectIdentity(
  project: TakeoffWorkspaceProjectIdentitySource | null | undefined,
): string {
  if (!project || typeof project !== "object") return "";
  const id = typeof project.id === "string" ? project.id : "";
  if (!id) return "";
  const documents = Array.isArray(project.documents) ? project.documents : [];
  const hashes = documents.map((document) =>
    document && typeof document === "object" && typeof document.sha256 === "string"
      ? document.sha256
      : "",
  );
  return `${id}\u0000${hashes.join("+")}`;
}

function sanitizeRowIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function sanitizeScheduleId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id ? id : null;
}

/** Fresh default session state; no shared arrays or objects. */
export function createTakeoffWorkspaceSessionState(
  projectIdentity: unknown = "",
): TakeoffWorkspaceSessionState {
  return {
    projectIdentity: typeof projectIdentity === "string" ? projectIdentity : "",
    view: DEFAULT_TAKEOFF_WORKSPACE_VIEW,
    definitionsSection: DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
    selectedScheduleId: null,
    selectedRowIds: [],
  };
}

/** Defensive copy; invalid fields fall back to defaults instead of throwing. */
export function cloneTakeoffWorkspaceSessionState(
  state: Partial<TakeoffWorkspaceSessionState> | null | undefined,
): TakeoffWorkspaceSessionState {
  if (!state || typeof state !== "object") return createTakeoffWorkspaceSessionState();
  return {
    projectIdentity: typeof state.projectIdentity === "string" ? state.projectIdentity : "",
    view: isTakeoffWorkspaceView(state.view) ? state.view : DEFAULT_TAKEOFF_WORKSPACE_VIEW,
    definitionsSection: isTakeoffDefinitionsSection(state.definitionsSection)
      ? state.definitionsSection
      : DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
    selectedScheduleId: sanitizeScheduleId(state.selectedScheduleId),
    selectedRowIds: sanitizeRowIds(state.selectedRowIds),
  };
}

/**
 * Keeps navigation and selection for the same project identity and resets
 * everything when the identity changes. Always returns a new copy and never
 * mutates the previous state.
 */
export function syncTakeoffWorkspaceSession(
  state: TakeoffWorkspaceSessionState | null | undefined,
  projectIdentity: unknown,
): TakeoffWorkspaceSessionState {
  const identity = typeof projectIdentity === "string" ? projectIdentity : "";
  if (!state || typeof state !== "object") return createTakeoffWorkspaceSessionState(identity);
  const current = cloneTakeoffWorkspaceSessionState(state);
  if (current.projectIdentity === identity) return current;
  return createTakeoffWorkspaceSessionState(identity);
}

/** The current view/section as a normalized target, without transient hints. */
export function activeTakeoffWorkspaceTarget(
  state: Partial<TakeoffWorkspaceSessionState> | null | undefined,
): TakeoffWorkspaceTarget {
  const sanitized = cloneTakeoffWorkspaceSessionState(state);
  if (sanitized.view === "definitions") {
    return normalizeTakeoffWorkspaceTarget({
      view: "definitions",
      section: sanitized.definitionsSection,
    });
  }
  return normalizeTakeoffWorkspaceTarget({ view: sanitized.view });
}

/**
 * Applies a deep-link target's navigation only (view and Definitioner section).
 * Focus hints stay on the target for the view host to consume; selection is
 * left untouched for the host that owns the target rows.
 */
export function applyTakeoffWorkspaceTarget(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  targetInput?: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const target = normalizeTakeoffWorkspaceTarget(targetInput);
  next.view = target.view;
  if (target.view === "definitions") next.definitionsSection = target.section;
  return next;
}

/** Selects one saved schedule by stable id, or clears the selection. */
export function selectTakeoffWorkspaceSchedule(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  scheduleId: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.selectedScheduleId = sanitizeScheduleId(scheduleId);
  return next;
}

/**
 * Resolves a session schedule selection against the current saved schedules.
 * A valid selected stable id is kept; otherwise the first saved schedule is
 * chosen, or null when the project has none. Never mutates its inputs.
 */
export function resolveTakeoffWorkspaceScheduleSelection(
  schedules: ReadonlyArray<{ id?: unknown }> | null | undefined,
  selectedId: unknown,
): string | null {
  const list = Array.isArray(schedules) ? schedules : [];
  const selected = sanitizeScheduleId(selectedId);
  const ids: string[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const id = sanitizeScheduleId(entry.id);
    if (id && !ids.includes(id)) ids.push(id);
  }
  if (selected && ids.includes(selected)) return selected;
  return ids[0] ?? null;
}

/** Replaces the active row selection with a defended, deduplicated copy. */
export function selectTakeoffWorkspaceRows(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  rowIds: readonly string[] | null | undefined,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.selectedRowIds = sanitizeRowIds(rowIds);
  return next;
}
