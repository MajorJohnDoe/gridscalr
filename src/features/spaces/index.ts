/**
 * Public surface of the spaces feature. The rules live in the pure model files;
 * other modules import only this index so the internals can move. The Phase 4
 * schedule source reads the same derived area from here.
 */
export { appendSpaceSuggestionChip, createSpacesRegister, openSpacesDialog } from "./ui";
export { applySpaceControlState, syncSpaceFormReadOnly } from "./ui/readOnly";
export { measurementAreaM2 } from "./model/area";
export { areaWarningText, spaceProblemText } from "./ui/messages";
export { spaceForm } from "./ui/form";
export { spaceKindLabel } from "./ui/row";
export {
  applySpaceDraft,
  createPendingRooms,
  linkSpaceSelection,
  saveSpaceDraft,
  unlinkSpaceSelection,
} from "./ui/registerActions";
export type {
  SpaceSuggestionChipContext,
  SpacesDialogOptions,
  SpacesRegister,
  SpacesRegisterOptions,
} from "./ui";
export type { SpaceFormOptions } from "./ui/form";
export type {
  RoomTextResult,
  SpaceDraftApplyFailure,
  SpaceDraftApplyResult,
} from "./ui/registerActions";
export {
  canReparent,
  createRoomsFromText,
  createSpace,
  deleteSpace,
  duplicateNumberSpaceIds,
  emptySpaceDraft,
  linkMeasurements,
  linkProblem,
  linkableSelection,
  linkMeasurement,
  manualAreaOf,
  moveSpace,
  parentCandidates,
  roomTextCandidates,
  spaceArea,
  spaceAreas,
  spaceDraftFor,
  spaceMeasurements,
  spaceSubtreeIds,
  spaceTree,
  suggestedSpaceForItem,
  suggestedSpaceForPoint,
  uniqueSpaces,
  unlinkMeasurement,
  updateSpace,
  validateSpaceDraft,
} from "./model";
export type {
  CreateRoomsResult,
  DeleteSpaceResult,
  LinkManyResult,
  LinkResult,
  RoomTextCandidate,
  SpaceArea,
  SpaceAreaSource,
  SpaceAreaWarning,
  SpaceDraft,
  SpaceMeasurement,
  SpaceMutationResult,
  SpaceNode,
  SpaceSuggestion,
  SuggestedSpaceOptions,
  SpaceProblem,
  SpaceProblemCode,
} from "./model";
