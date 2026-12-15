/**
 * Public surface of the unified takeoff workspace ("Mängd"): one movable,
 * non-modal dialog whose lenses mount the hub, quantities and summary-card
 * editors from their own public surfaces. Other modules import only this
 * index; opening the dialog never writes project data.
 */
export { openTakeoffDialog, type TakeoffDialogOptions } from "./ui/dialog";
export {
  TAKEOFF_LENSES,
  cardObjectFocusId,
  isTakeoffLens,
  wasteEntriesForRows,
  type TakeoffLens,
  type WasteRowEntry,
} from "./model";
