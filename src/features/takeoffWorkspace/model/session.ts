import { cloneScheduleViewState, type ScheduleViewState } from "../../../model/scheduleView";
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

import {
  sanitizeTakeoffOrderKpiTrace,
  sanitizeTakeoffOrderRowKey,
  type TakeoffOrderKpiTrace,
  type TakeoffOrderSelectionState,
} from "./order";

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
  /** Session-only search in the saved-schedule rail. */
  scheduleRailSearch: string;
  /** Session-only view overlays per saved schedule id. */
  scheduleViews: Record<string, ScheduleViewState>;
  /** Session-collapsed group keys per saved schedule id. */
  collapsedGroups: Record<string, string[]>;
  /** Beställning selected row derived key (stable across filters/language). */
  orderSelectedRowKey: string | null;
  /** Beställning KPI trace focus; row selection clears it. */
  orderKpiTrace: TakeoffOrderKpiTrace | null;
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

function emptyRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

function ownValue<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function sanitizeScheduleViews(value: unknown): Record<string, ScheduleViewState> {
  const result = emptyRecord<ScheduleViewState>();
  if (!value || typeof value !== "object") return result;
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const id = sanitizeScheduleId(key);
    if (!id || !entry || typeof entry !== "object") continue;
    result[id] = cloneScheduleViewState(entry);
  }
  return result;
}

function sanitizeCollapsedGroups(value: unknown): Record<string, string[]> {
  const result = emptyRecord<string[]>();
  if (!value || typeof value !== "object") return result;
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const id = sanitizeScheduleId(key);
    if (!id || !Array.isArray(entry)) continue;
    const groups: string[] = [];
    for (const group of entry) {
      if (typeof group !== "string") continue;
      const trimmed = group.trim();
      if (trimmed && !groups.includes(trimmed)) groups.push(trimmed);
    }
    if (groups.length) result[id] = groups;
  }
  return result;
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
    scheduleRailSearch: "",
    scheduleViews: emptyRecord<ScheduleViewState>(),
    collapsedGroups: emptyRecord<string[]>(),
    orderSelectedRowKey: null,
    orderKpiTrace: null,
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
    scheduleRailSearch:
      typeof state.scheduleRailSearch === "string" ? state.scheduleRailSearch : "",
    scheduleViews: sanitizeScheduleViews(state.scheduleViews),
    collapsedGroups: sanitizeCollapsedGroups(state.collapsedGroups),
    orderSelectedRowKey: sanitizeTakeoffOrderRowKey(state.orderSelectedRowKey),
    orderKpiTrace: sanitizeTakeoffOrderKpiTrace(state.orderKpiTrace),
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
  const id = sanitizeScheduleId(scheduleId);
  if (next.selectedScheduleId !== id) next.selectedRowIds = [];
  next.selectedScheduleId = id;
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

/**
 * Selects one row of the active schedule, or clears the row selection. A stale
 * schedule id never changes the selection.
 */
export function selectTakeoffWorkspaceRow(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  scheduleId: unknown,
  rowId: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const schedule = sanitizeScheduleId(scheduleId);
  if (!schedule || next.selectedScheduleId !== schedule) return next;
  const row = typeof rowId === "string" ? rowId.trim() : "";
  next.selectedRowIds = row ? [row] : [];
  return next;
}

/** Session UI action forwarded from Mängdscheman to the controller. */
export type TakeoffScheduleSessionChange =
  | { type: "railSearch"; search: string }
  | { type: "view"; scheduleId: string; view: ScheduleViewState }
  | { type: "resetView"; scheduleId: string }
  | { type: "toggleGroup"; scheduleId: string; groupKey: string }
  | { type: "selectRow"; scheduleId: string; rowId: string | null };

/** Session-only rail search; never persisted or written to the project. */
export function setTakeoffWorkspaceRailSearch(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  search: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.scheduleRailSearch = typeof search === "string" ? search : "";
  return next;
}

/** Stores one schedule's session view overlays without touching the definition. */
export function setTakeoffWorkspaceScheduleView(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  scheduleId: unknown,
  view: Partial<ScheduleViewState> | null | undefined,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const id = sanitizeScheduleId(scheduleId);
  if (!id) return next;
  next.scheduleViews[id] = cloneScheduleViewState(view);
  return next;
}

/** Resets one schedule's session overlays to the saved definition values. */
export function resetTakeoffWorkspaceScheduleView(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  scheduleId: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const id = sanitizeScheduleId(scheduleId);
  if (id && Object.hasOwn(next.scheduleViews, id)) delete next.scheduleViews[id];
  return next;
}

/** Toggles one collapsed group key for a schedule in this session. */
export function toggleTakeoffWorkspaceCollapsedGroup(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  scheduleId: unknown,
  groupKey: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const id = sanitizeScheduleId(scheduleId);
  const key = typeof groupKey === "string" ? groupKey.trim() : "";
  if (!id || !key) return next;
  const current = ownValue(next.collapsedGroups, id) ?? [];
  if (current.includes(key)) {
    const remaining = current.filter((entry) => entry !== key);
    if (remaining.length) next.collapsedGroups[id] = remaining;
    else if (Object.hasOwn(next.collapsedGroups, id)) delete next.collapsedGroups[id];
  } else {
    next.collapsedGroups[id] = [...current, key];
  }
  return next;
}

/** Applies one Mängdscheman session action without touching the project. */
export function applyTakeoffScheduleSessionChange(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  change: TakeoffScheduleSessionChange,
): TakeoffWorkspaceSessionState {
  switch (change.type) {
    case "railSearch":
      return setTakeoffWorkspaceRailSearch(state, change.search);
    case "view":
      return setTakeoffWorkspaceScheduleView(state, change.scheduleId, change.view);
    case "resetView":
      return resetTakeoffWorkspaceScheduleView(state, change.scheduleId);
    case "toggleGroup":
      return toggleTakeoffWorkspaceCollapsedGroup(state, change.scheduleId, change.groupKey);
    case "selectRow":
      return selectTakeoffWorkspaceRow(state, change.scheduleId, change.rowId);
  }
}

/** Applies the Beställning row selection/KPI trace pair from the order view. */
export function setTakeoffWorkspaceOrderSelection(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  selection: Partial<TakeoffOrderSelectionState> | null | undefined,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  if (!selection || typeof selection !== "object") return next;
  next.orderSelectedRowKey = sanitizeTakeoffOrderRowKey(selection.selectedRowKey);
  next.orderKpiTrace = sanitizeTakeoffOrderKpiTrace(selection.kpiTrace);
  return next;
}

/** Selects one Beställning row; selecting a row switches the inspector to it. */
export function selectTakeoffWorkspaceOrderRow(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  rowKey: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.orderSelectedRowKey = sanitizeTakeoffOrderRowKey(rowKey);
  next.orderKpiTrace = null;
  return next;
}

/** Keeps the row selection and focuses the inspector on a KPI trace. */
export function setTakeoffWorkspaceOrderKpiTrace(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  trace: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.orderKpiTrace = sanitizeTakeoffOrderKpiTrace(trace);
  return next;
}
