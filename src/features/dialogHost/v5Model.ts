/**
 * Pure V5 dialog surface rules (issue #649): archetype/height classes, the
 * default tab-vs-rail rule and roving tab keyboard order. No DOM or state.
 */

export type DlgArchetype =
  "prompt" | "form" | "standard" | "wide" | "settings" | "workspace" | "takeoff";

export type DlgHeight = "workspace" | "settings" | "help";

export type DlgNavMode = "tabs" | "side" | "help";

const ARCHETYPE_CLASSES: Record<DlgArchetype, string> = {
  prompt: "a-prompt",
  form: "a-form",
  standard: "a-std",
  wide: "a-std-wide",
  settings: "a-settings",
  workspace: "a-workspace",
  takeoff: "a-workspace a-1080",
};

const HEIGHT_CLASSES: Record<DlgHeight, string> = {
  workspace: "h-workspace",
  settings: "h-settings",
  help: "h-help",
};

/** V5 shell class list for an archetype and optional fixed height. */
export function dlgShellClass(archetype: DlgArchetype = "standard", height?: DlgHeight): string {
  const classes = ["dlg", ARCHETYPE_CLASSES[archetype]];
  if (height) classes.push(HEIGHT_CLASSES[height]);
  return classes.join(" ");
}

/**
 * V5 navigation rule: top tabs for 2–4 sections, side rail for 5+ categories.
 * One section needs no navigation chrome; callers normally pass it as body.
 */
export function defaultDlgNavMode(sectionCount: number): DlgNavMode {
  return sectionCount >= 5 ? "side" : "tabs";
}

export type DlgNavOrientation = "horizontal" | "vertical";

/**
 * Returns the next section index for a tab/rail key press, wrapping at the
 * ends. Returns null when the key is not a navigation key. Home/End jump to
 * the first/last section.
 */
export function nextDlgNavIndex(
  current: number,
  count: number,
  key: string,
  orientation: DlgNavOrientation,
): number | null {
  if (count <= 0) return null;
  const start = ((current % count) + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const previous = orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";
  const next = orientation === "horizontal" ? "ArrowRight" : "ArrowDown";
  if (key === previous) return (start - 1 + count) % count;
  if (key === next) return (start + 1) % count;
  return null;
}
