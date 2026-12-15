/**
 * Pure placement rules for a help-tip popup: prefer below the trigger, flip
 * above when the space below does not fit, and always clamp the result inside
 * the viewport. Nothing here touches the DOM, so the flip/clamp contract can
 * be tested with plain rectangles.
 */

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

/** Gap kept between the trigger, the popup and the viewport edge. */
export const HELP_TIP_MARGIN = 8;
export const HELP_TIP_GAP = 6;
/** Widest popup; the CSS carries the same cap for wrapped text. */
export const HELP_TIP_MAX_WIDTH = 280;

export type HelpTipPlacement = "below" | "above";

export interface HelpTipPosition {
  left: number;
  top: number;
  placement: HelpTipPlacement;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Places the popup beside `trigger`. Below wins when it fits; above wins next;
 * when neither side fits whole, the side with more room wins and both axes are
 * clamped so no part of the popup leaves the viewport. A popup larger than
 * the viewport keeps its top-left at the margin, so its first lines stay
 * readable (the CSS caps the height and lets the text scroll).
 */
export function placeHelpTip(
  trigger: RectLike,
  tip: SizeLike,
  viewport: SizeLike,
  margin = HELP_TIP_MARGIN,
  gap = HELP_TIP_GAP,
): HelpTipPosition {
  const width = Math.min(tip.width, Math.max(0, viewport.width - margin * 2));
  const belowTop = trigger.bottom + gap;
  const aboveTop = trigger.top - gap - tip.height;
  const fitsBelow = belowTop + tip.height <= viewport.height - margin;
  const fitsAbove = aboveTop >= margin;

  let placement: HelpTipPlacement;
  let top: number;
  if (fitsBelow) {
    placement = "below";
    top = belowTop;
  } else if (fitsAbove) {
    placement = "above";
    top = aboveTop;
  } else {
    const belowSpace = viewport.height - margin - belowTop;
    const aboveSpace = trigger.top - gap - margin;
    placement = aboveSpace > belowSpace ? "above" : "below";
    top = placement === "above" ? aboveTop : belowTop;
  }

  const maxTop = Math.max(margin, viewport.height - tip.height - margin);
  const maxLeft = Math.max(margin, viewport.width - width - margin);
  return {
    left: clamp(trigger.left, margin, maxLeft),
    top: clamp(top, margin, maxTop),
    placement,
  };
}
