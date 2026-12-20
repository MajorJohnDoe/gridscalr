export {
  closeToolChestPanel,
  copySetToHome,
  createSetForHome,
  currentTokenValues,
  defaultToolChestSelection,
  deleteSetForHome,
  duplicateSetForHome,
  ensureToolChestSelection,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  isToolChestPanelOpen,
  nowIso,
  openToolChestPanel,
  selectToolChestSet,
  setToolChestSearch,
  setToolChestSources,
  reorderSetForHome,
  setSetFavouriteForHome,
  setsForHome,
  toggleToolChestPanel,
  updateSetForHome,
  type ArmedTool,
  type ToolChestSetSelection,
  type ToolChestState,
} from "./state";

export { armedPropertiesFor, applyArmedPropertiesToItem } from "./armedProperties";

export {
  armTool,
  disarmTool,
  dropToolChestTool,
  getArmedTool,
  handleToolChestEscape,
  placeToolChestCopy,
  setArmedRepeat,
  toolChestCanvasHooks,
  toolChestGhost,
} from "./placing";

export {
  copyToolToSetForHome,
  deleteToolForHome,
  insertToolForHome,
  moveToolBetweenOwnSets,
  saveSelectionAsTool,
  setToolFavouriteForHome,
  updateToolForHome,
  updateToolFromSelection,
} from "./tools";

export {
  applyImportedSets,
  exportSetFlow,
  importSetFlow,
  promptForPackagedToolSets,
} from "./flows";

export { refreshDynamicValues, selectionHasDynamicText } from "./dynamic";

export {
  addTemplateRefToSet,
  applyTemplateRef,
  templateEntries,
  type TemplateEntry,
} from "./templates";

export {
  analyzeSelectionComposition,
  buildSelectionTool,
  isValidSelectionSnapshot,
  selectionSnapshotLayerKind,
  selectionSnapshotResourceRefs,
  selectionToolSummary,
  selectionToolUserTemplate,
  type SelectionAnalysisOptions,
  type SelectionComposition,
  type SelectionCompositionResult,
  type SelectionSnapshotProblem,
} from "./model/selectionTool";

export {
  findProjectAssetForSelectionResource,
  planSelectionPlacement,
  selectionPreviewItems,
  type SelectionPlacementFailure,
  type SelectionPlacementInput,
  type SelectionPlacementPlan,
  type SelectionPlacementResult,
  type SelectionResourceResolution,
  type SelectionResourceResolver,
} from "./model/selectionPlacement";

export {
  analyzeSelectionCompositionAsync,
  createSelectionArmedState,
  localSelectionResourceSync,
  projectSelectionResourceAsync,
  projectSelectionResourceSync,
  resolveArmedSelectionResource,
  resolveSelectionAssetResource,
  resolveSelectionToolResource,
  selectionToolResourceMissing,
} from "./selectionResources";

export { saveCompositionAsTool, type SaveSelectionToolRequest } from "./selectionTools";

export { openSelectionToolSaveDialog, selectionProblemMessage } from "./ui/selectionSaveDialog";

export { renderToolChestPanel } from "./ui/panel";

export { bindToolChestUiHost } from "./uiHost";

export {
  armedNeedsUser,
  armedOverrideKeys,
  armedTokenUser,
  hasArmedOverrides,
  resetArmedOverrides,
  setArmedTokenUser,
  type ToolChestOverrideKey,
} from "./overrides";

export { openSaveToolDialog, openUpdateToolDialog, openAddToSetDialog } from "./ui/saveDialog";

export {
  addImageFilesToSet,
  saveImageSelectionAsTool,
  selectedImageCanBecomeTool,
  updateImageToolFromSelection,
  type ImageToolAddResult,
  type ImageToolAddStatus,
  type SaveImageToolRequest,
} from "./imageTools";

export {
  addImageFilesWithDialog,
  openAddImageToolsFlow,
  showImageToolResults,
} from "./ui/imageToolDialog";

export { dropImageFilesOnToolChest, installToolChestImageDrop } from "./ui/imageDrop";

export {
  dropFilesOnToolChestManager,
  leaveToolChestManager,
  overToolChestManager,
} from "./ui/manager/nativeDrop";

export { imageOverrideControls } from "./ui/imageOverridesBar";

export {
  armedImageSettings,
  setArmedImageMode,
  setArmedImageOpacity,
  setArmedImageRotation,
  setArmedImageSize,
} from "./imageOverrides";

export { imageToolResourceMissing, resolveImageToolResource } from "./imageResources";

export {
  ingestImageToolInput,
  resourceFromImageAsset,
  type ImageToolIngestResult,
  type ImageToolInput,
} from "./io/imageToolIntake";

export {
  cachedImageThumbnail,
  clearImageThumbnailMemoryForTests,
  generateImageThumbnail,
} from "./io/imageThumbnails";

export {
  buildImageToolFromItem,
  buildImageToolFromResource,
  clampImageToolOpacity,
  clampImageToolRotation,
  clampImageToolSize,
  findProjectAssetForResource,
  imagePayloadFromItem,
  imageToolResourceRef,
  isUsableImageResource,
} from "./model/imageTool";

export {
  buildPlacedImageItem,
  clearImageOverrides,
  createArmedImageState,
  effectiveImageSettings,
  imagePlacementPoints,
  imageOverrideKeys,
  setImageModeOverride,
  setImageOpacityOverride,
  setImageRotationOverride,
  setImageSizeOverride,
  type ArmedImageState,
  type ImageToolOverrideKey,
  type ImageToolOverrides,
  type ImageToolSettings,
} from "./model/imagePlacement";

export { openToolChestManagerDialog } from "./ui/manager";

export { renderStoragePanel } from "./ui/storagePanel";

export {
  TOOL_CHEST_LIBRARY_LIMIT,
  cleanupUnusedLocalResources,
  clearLocalThumbnailCache,
  flushLocalLibrary,
  getLocalLibraryResources,
  initializeLocalLibrary,
  loadDisplayName,
  loadLocalToolSets,
  loadLocalToolSetsWithReport,
  localLibraryLastError,
  localLibrarySnapshotView,
  localLibraryStorageKind,
  localResourceGcSummary,
  localStorageBudgetSummary,
  localThumbnailStats,
  mutateLocalLibrary,
  onLocalLibraryChange,
  onLocalLibraryError,
  resetLocalLibraryForTests,
  saveDisplayName,
  saveLocalToolSets,
} from "./io/localLibrary";

export type { LocalLibraryMutation } from "./io/libraryController";

export type { LibraryErrorCode, LibraryStorageKind, ThumbnailRecord } from "./model/libraryPort";
