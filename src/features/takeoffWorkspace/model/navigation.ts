/**
 * Pure navigation model for the unified takeoff workspace. One window holds the
 * three primary views and the secondary Definitioner area; this module owns
 * their ids, the normalized deep-link target and deterministic target keys.
 * It has no DOM, store, i18n or feature dependencies.
 */

export const TAKEOFF_PRIMARY_VIEWS = ["schedules", "order", "spaces"] as const;
export type TakeoffPrimaryView = (typeof TAKEOFF_PRIMARY_VIEWS)[number];

/** Secondary Definitioner sections; schema/tables deliberately does not exist. */
export const TAKEOFF_DEFINITIONS_SECTIONS = ["objects", "fields", "cards"] as const;
export type TakeoffDefinitionsSection = (typeof TAKEOFF_DEFINITIONS_SECTIONS)[number];

/** All tabs in the single window: the primary views plus Definitioner. */
export const TAKEOFF_WORKSPACE_VIEWS = [...TAKEOFF_PRIMARY_VIEWS, "definitions"] as const;
export type TakeoffWorkspaceView = (typeof TAKEOFF_WORKSPACE_VIEWS)[number];

/** Focus targets a deep link can name besides its row/card id. */
export const TAKEOFF_WORKSPACE_FOCUS_CONTROLS = ["row", "manageFields", "customFields"] as const;
export type TakeoffWorkspaceFocusControl = (typeof TAKEOFF_WORKSPACE_FOCUS_CONTROLS)[number];

export const DEFAULT_TAKEOFF_WORKSPACE_VIEW: TakeoffPrimaryView = "schedules";
export const DEFAULT_TAKEOFF_DEFINITIONS_SECTION: TakeoffDefinitionsSection = "objects";

export function isTakeoffPrimaryView(value: unknown): value is TakeoffPrimaryView {
  return typeof value === "string" && (TAKEOFF_PRIMARY_VIEWS as readonly string[]).includes(value);
}

export function isTakeoffDefinitionsSection(value: unknown): value is TakeoffDefinitionsSection {
  return (
    typeof value === "string" && (TAKEOFF_DEFINITIONS_SECTIONS as readonly string[]).includes(value)
  );
}

export function isTakeoffWorkspaceView(value: unknown): value is TakeoffWorkspaceView {
  return (
    typeof value === "string" && (TAKEOFF_WORKSPACE_VIEWS as readonly string[]).includes(value)
  );
}

export function isTakeoffWorkspaceFocusControl(
  value: unknown,
): value is TakeoffWorkspaceFocusControl {
  return (
    typeof value === "string" &&
    (TAKEOFF_WORKSPACE_FOCUS_CONTROLS as readonly string[]).includes(value)
  );
}

/** Options accepted by workspace navigation/deep links. */
export interface TakeoffWorkspaceTargetInput {
  view?: TakeoffWorkspaceView | null;
  section?: TakeoffDefinitionsSection | null;
  /** Stable row/card/schedule/space id to select and focus. */
  focusId?: string | null;
  /** Alternate control to focus inside the destination. */
  focusControl?: TakeoffWorkspaceFocusControl | null;
  /** Briefly pulse the focused element after navigation. */
  pulse?: boolean | null;
}

export interface TakeoffWorkspaceTargetHints {
  focusId?: string;
  focusControl?: TakeoffWorkspaceFocusControl;
  pulse?: boolean;
}

export interface TakeoffPrimaryViewTarget extends TakeoffWorkspaceTargetHints {
  view: TakeoffPrimaryView;
  section?: undefined;
}

export interface TakeoffDefinitionsTarget extends TakeoffWorkspaceTargetHints {
  view: "definitions";
  section: TakeoffDefinitionsSection;
}

/** A normalized target: primary views carry no section; definitions always do. */
export type TakeoffWorkspaceTarget = TakeoffPrimaryViewTarget | TakeoffDefinitionsTarget;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Normalizes any caller/legacy input to a complete target. Defaults to
 * Mängdscheman; an explicit valid Definitioner section implies the definitions
 * view when no view is given. Invalid fields are ignored, never thrown.
 */
export function normalizeTakeoffWorkspaceTarget(input?: unknown): TakeoffWorkspaceTarget {
  const source = isRecord(input) ? input : {};
  const section = isTakeoffDefinitionsSection(source.section) ? source.section : undefined;
  const view: TakeoffWorkspaceView = isTakeoffWorkspaceView(source.view)
    ? source.view
    : section
      ? "definitions"
      : DEFAULT_TAKEOFF_WORKSPACE_VIEW;
  const focusId = nonEmptyString(source.focusId);
  const focusControl = isTakeoffWorkspaceFocusControl(source.focusControl)
    ? source.focusControl
    : undefined;
  const pulse = source.pulse === true ? true : undefined;
  const hints: TakeoffWorkspaceTargetHints = {
    ...(focusId ? { focusId } : {}),
    ...(focusControl ? { focusControl } : {}),
    ...(pulse ? { pulse } : {}),
  };
  if (view === "definitions") {
    return {
      view: "definitions",
      section: section ?? DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
      ...hints,
    };
  }
  return { view, ...hints };
}

/** The default target: Mängdscheman with no focus hints. Returns a fresh copy. */
export function defaultTakeoffWorkspaceTarget(): TakeoffPrimaryViewTarget {
  return { view: DEFAULT_TAKEOFF_WORKSPACE_VIEW };
}

/**
 * Deterministic serialization of a normalized target. Equivalent inputs share
 * one key even if they differ in omitted/undefined/false fields or order.
 */
export function takeoffWorkspaceTargetKey(input?: unknown): string {
  const target = normalizeTakeoffWorkspaceTarget(input);
  return JSON.stringify([
    target.view,
    target.view === "definitions" ? target.section : null,
    target.focusId ?? null,
    target.focusControl ?? null,
    target.pulse === true,
  ]);
}

/** True when two raw or normalized targets normalize to the same target. */
export function sameTakeoffWorkspaceTarget(left?: unknown, right?: unknown): boolean {
  return takeoffWorkspaceTargetKey(left) === takeoffWorkspaceTargetKey(right);
}
