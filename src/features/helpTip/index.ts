/**
 * Public surface of the contextual help-tip control: a small (?) button that
 * shows one concise explanation on hover, keyboard focus or click/tap,
 * dismissible with Escape through the shared transient-overlay registry and
 * painted in a body portal so no dialog boundary can clip it. Callers pass
 * the already-localized topic and text through `t()`.
 */

export { closeHelpTip, helpTip, isHelpTipOpen } from "./controller";
export {
  HELP_TIP_GAP,
  HELP_TIP_MARGIN,
  HELP_TIP_MAX_WIDTH,
  placeHelpTip,
  type HelpTipPosition,
  type HelpTipPlacement,
  type RectLike,
  type SizeLike,
} from "./model";
