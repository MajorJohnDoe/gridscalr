/**
 * Pure legacy-entry alias mapping for the unified takeoff workspace. The old
 * Takeoff settings hub, Order dialog, Spaces dialog and workspace entry all
 * become targets in the one window; existing callers stay untouched until later
 * layers wire them to these helpers.
 */

import { normalizeTakeoffWorkspaceTarget, type TakeoffWorkspaceTarget } from "./navigation";

export const LEGACY_TAKEOFF_SETTINGS_TABS = ["objects", "fields", "tables", "cards"] as const;
export type LegacyTakeoffSettingsTab = (typeof LEGACY_TAKEOFF_SETTINGS_TABS)[number];

export interface LegacyTakeoffSettingsTarget {
  tab?: LegacyTakeoffSettingsTab | string | null;
  focusId?: string | null;
}

export interface LegacySpacesTargetOptions {
  /** Old spaces dialog option: select this space and clear a hiding search. */
  revealSpaceId?: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLegacySettingsTab(value: unknown): value is LegacyTakeoffSettingsTab {
  return (
    typeof value === "string" && (LEGACY_TAKEOFF_SETTINGS_TABS as readonly string[]).includes(value)
  );
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

/**
 * Maps the old Takeoff settings target to the unified workspace. Objects,
 * Fields and Cards become Definitioner sections; the old Tables tab becomes the
 * Mängdscheman view (there is no Schema tab in Definitioner). A missing or
 * unknown tab keeps the old Objects default; focusId is carried as the target
 * focus hint for every tab.
 */
export function legacyTakeoffSettingsTarget(
  target?: LegacyTakeoffSettingsTarget | LegacyTakeoffSettingsTab | string | null,
): TakeoffWorkspaceTarget {
  let rawTab: unknown;
  let rawFocusId: unknown;
  if (typeof target === "string") {
    rawTab = target;
  } else if (isRecord(target)) {
    rawTab = target.tab;
    rawFocusId = target.focusId;
  }
  const focusId = nonEmptyString(rawFocusId);
  const tab: LegacyTakeoffSettingsTab = isLegacySettingsTab(rawTab) ? rawTab : "objects";
  if (tab === "tables") {
    return normalizeTakeoffWorkspaceTarget({ view: "schedules", focusId });
  }
  return normalizeTakeoffWorkspaceTarget({ view: "definitions", section: tab, focusId });
}

/** Beställning… / the old Order dialog opens the Beställning primary view. */
export function legacyOrderTarget(): TakeoffWorkspaceTarget {
  return normalizeTakeoffWorkspaceTarget({ view: "order" });
}

/**
 * Utrymmen… / the old Spaces dialog opens the Utrymmen primary view. The old
 * revealSpaceId option (or a bare space id string) becomes the target focusId
 * for selecting and focusing that space.
 */
export function legacySpacesTarget(
  options: LegacySpacesTargetOptions | string | null = {},
): TakeoffWorkspaceTarget {
  let rawReveal: unknown;
  if (typeof options === "string") rawReveal = options;
  else if (isRecord(options)) rawReveal = options.revealSpaceId;
  const focusId = nonEmptyString(rawReveal);
  return normalizeTakeoffWorkspaceTarget({ view: "spaces", focusId });
}

/** The old workspace/takeoff default entry opens Mängdscheman. */
export function legacyWorkspaceTarget(): TakeoffWorkspaceTarget {
  return normalizeTakeoffWorkspaceTarget({ view: "schedules" });
}
