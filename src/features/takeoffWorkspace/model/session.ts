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
  cloneTakeoffFieldsFilter,
  cloneTakeoffObjectsFilter,
  createSessionRecord,
  createTakeoffFieldsFilter,
  createTakeoffObjectsFilter,
  sanitizeSessionCollapsedGroups,
  sanitizeSessionRowIds,
  sanitizeSessionScheduleId,
  sanitizeSessionScheduleViews,
  sessionOwnValue,
  type TakeoffFieldsFilter,
  type TakeoffObjectsFilter,
} from "./sessionFields";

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
  /** Session-only Definitioner · Objekt search and type filter. */
  definitionsObjectsFilter: TakeoffObjectsFilter;
  /** Session-only Definitioner · Fält search and scope filter. */
  definitionsFieldsFilter: TakeoffFieldsFilter;
  /** Selected Definitioner · Objekt row id, or null. */
  definitionsObjectSelection: string | null;
  /** Selected Definitioner · Fält field id, or null. */
  definitionsFieldSelection: string | null;
  /** Selected Definitioner · Nyckeltal card id, or null. */
  definitionsCardSelection: string | null;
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
    scheduleViews: createSessionRecord<ScheduleViewState>(),
    collapsedGroups: createSessionRecord<string[]>(),
    orderSelectedRowKey: null,
    orderKpiTrace: null,
    definitionsObjectsFilter: createTakeoffObjectsFilter(),
    definitionsFieldsFilter: createTakeoffFieldsFilter(),
    definitionsObjectSelection: null,
    definitionsFieldSelection: null,
    definitionsCardSelection: null,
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
    selectedScheduleId: sanitizeSessionScheduleId(state.selectedScheduleId),
    selectedRowIds: sanitizeSessionRowIds(state.selectedRowIds),
    scheduleRailSearch:
      typeof state.scheduleRailSearch === "string" ? state.scheduleRailSearch : "",
    scheduleViews: sanitizeSessionScheduleViews(state.scheduleViews),
    collapsedGroups: sanitizeSessionCollapsedGroups(state.collapsedGroups),
    orderSelectedRowKey: sanitizeTakeoffOrderRowKey(state.orderSelectedRowKey),
    orderKpiTrace: sanitizeTakeoffOrderKpiTrace(state.orderKpiTrace),
    definitionsObjectsFilter: cloneTakeoffObjectsFilter(state.definitionsObjectsFilter),
    definitionsFieldsFilter: cloneTakeoffFieldsFilter(state.definitionsFieldsFilter),
    definitionsObjectSelection: sanitizeSessionScheduleId(state.definitionsObjectSelection),
    definitionsFieldSelection: sanitizeSessionScheduleId(state.definitionsFieldSelection),
    definitionsCardSelection: sanitizeSessionScheduleId(state.definitionsCardSelection),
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
  const id = sanitizeSessionScheduleId(scheduleId);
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
  const selected = sanitizeSessionScheduleId(selectedId);
  const ids: string[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const id = sanitizeSessionScheduleId(entry.id);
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
  next.selectedRowIds = sanitizeSessionRowIds(rowIds);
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
  const schedule = sanitizeSessionScheduleId(scheduleId);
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

/** Session-only Definitioner · Objekt search/type filter; never persisted. */
export function setTakeoffWorkspaceDefinitionsFilter(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  filter: Partial<TakeoffObjectsFilter> | null | undefined,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const input = filter && typeof filter === "object" ? filter : {};
  next.definitionsObjectsFilter = cloneTakeoffObjectsFilter({
    search: input.search === undefined ? next.definitionsObjectsFilter.search : input.search,
    kind: input.kind === undefined ? next.definitionsObjectsFilter.kind : input.kind,
  });
  return next;
}

/** Session-only Definitioner · Fält search/scope filter; never persisted. */
export function setTakeoffWorkspaceDefinitionsFieldsFilter(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  filter: Partial<TakeoffFieldsFilter> | null | undefined,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const input = filter && typeof filter === "object" ? filter : {};
  next.definitionsFieldsFilter = cloneTakeoffFieldsFilter({
    search: input.search === undefined ? next.definitionsFieldsFilter.search : input.search,
    scope: input.scope === undefined ? next.definitionsFieldsFilter.scope : input.scope,
  });
  return next;
}

/** Stores one schedule's session view overlays without touching the definition. */
export function setTakeoffWorkspaceScheduleView(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  scheduleId: unknown,
  view: Partial<ScheduleViewState> | null | undefined,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  const id = sanitizeSessionScheduleId(scheduleId);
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
  const id = sanitizeSessionScheduleId(scheduleId);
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
  const id = sanitizeSessionScheduleId(scheduleId);
  const key = typeof groupKey === "string" ? groupKey.trim() : "";
  if (!id || !key) return next;
  const current = sessionOwnValue(next.collapsedGroups, id) ?? [];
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
