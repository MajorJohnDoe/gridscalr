/**
 * Dialog window host: the shared movable, non-modal dialog shell, its stacking
 * and focus rules, and the small shared prompts.
 */

export {
  closeAllDialogs,
  closeTopDialog,
  dialogCount,
  mountDialog,
  topDialogId,
  type DialogSurface,
  type MountedDialog,
} from "./controller";
export {
  checkDialogTarget,
  clampDialogPosition,
  DialogStack,
  DIALOG_MARGIN,
  DIALOG_Z_BASE,
  WORKSPACE_DIALOG_MAX_HEIGHT,
  WORKSPACE_DIALOG_MAX_WIDTH,
  WORKSPACE_DIALOG_MIN_HEIGHT,
  WORKSPACE_DIALOG_VIEWPORT_GAP,
  targetIdentity,
  workspaceDialogSize,
  type DialogAction,
  type DialogTarget,
  type Point,
  type ResolvedTarget,
  type Size,
  type TargetKind,
  type TargetProblem,
} from "./model";
export {
  confirmDialog,
  depthDialog,
  messageDialog,
  openDialog,
  passwordDialog,
  revalidateTarget,
  revalidateTargetNow,
  setDialogTitle,
  textDialog,
  unsavedChangesDialog,
  type ConfirmOptions,
  type DialogOptions,
  type UnsavedChangesChoice,
} from "./ui";
export { openDlg, type DlgOptions } from "./surface";
export {
  createDlgNavigation,
  type DlgNavigation,
  type DlgNavigationOptions,
  type DlgSection,
} from "./v5Navigation";
export {
  defaultDlgNavMode,
  dlgShellClass,
  nextDlgNavIndex,
  type DlgArchetype,
  type DlgHeight,
  type DlgNavMode,
  type DlgNavOrientation,
} from "./v5Model";
