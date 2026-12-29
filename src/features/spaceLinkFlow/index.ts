/**
 * Drawing-side multi-select flow for linking/unlinking area measurements from
 * Utrymmen (issue #755). Pure eligibility/apply rules live in `model.ts`; the
 * singleton lifecycle lives in `controller.ts`; the movable panel is `ui.ts`
 * and the canvas highlights are `canvas.ts`. Other modules import this surface
 * only.
 */

export {
  disposeSpaceLinkFlow,
  cancelActiveSpaceLinkFlow,
  isSpaceLinkFlowActive,
  rejectSpaceLinkFlowToolChest,
  spaceLinkFlowCanvasClick,
  startSpaceLinkFlow,
} from "./controller";
export {
  configureSpaceLinkFlowHost,
  type SpaceLinkFlowHost,
  type SpaceLinkFlowRestoreOutcome,
} from "./host";
export {
  drawSpaceLinkFlowInteraction,
  drawSpaceLinkFlowOverlay,
  invalidateSpaceLinkFlowCanvases,
  registerSpaceLinkFlowCanvas,
  setSpaceLinkFlowCanvasSource,
  type SpaceLinkFlowCanvasSource,
  type SpaceLinkFlowOverlayContext,
  type SpaceLinkFlowOverlaySource,
  type SpaceLinkFlowPalette,
} from "./canvas";
export {
  SPACE_LINK_FLOW_BLOCKED,
  SPACE_LINK_FLOW_HOVER,
  applySpaceLinkFlow,
  hitSpaceLinkTarget,
  removeSpaceLinkSelection,
  sameSelectionRef,
  spaceLinkFlowCandidates,
  spaceLinkFlowEntry,
  spaceLinkFlowProjectIdentity,
  spaceLinkFlowState,
  spaceLinkFlowVisual,
  toggleSpaceLinkSelection,
  type SpaceLinkFlowApplyResult,
  type SpaceLinkFlowCandidate,
  type SpaceLinkFlowConfirmReason,
  type SpaceLinkFlowEntry,
  type SpaceLinkFlowFlag,
  type SpaceLinkFlowMode,
  type SpaceLinkFlowReason,
  type SpaceLinkFlowState,
  type SpaceLinkFlowVisual,
} from "./model";
