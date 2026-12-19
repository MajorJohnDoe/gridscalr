/**
 * Public surface of Verktygslådan (Tool Chest), Phase 1 (ADR 0018): the
 * docked panel and rail button wiring, set/tool CRUD across the project and
 * computer homes, copy-on-place arming, save-from-selection dialogs,
 * dynamic tokens, takeoff-template references, per-set export/import and
 * the package recipient prompt. Other modules import only this index.
 */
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
export {
  collectSetAssetHashes,
  collectSetsAssetHashes,
  planResourceGc,
  projectAssetByHash,
  projectResourcesByHash,
  resourceApproxPayloadBytes,
  resourcesByHash,
  resourcesForHashes,
  setResources,
  type ResourceGcPlan,
} from "./model/resources";
export {
  budgetUsage,
  setResourceBytes,
  totalResourceBytes,
  type BudgetUsage,
} from "./model/storageBudget";
export {
  assetContentHash,
  computeResourceHash,
  contentResourceFromBytes,
  contentResourceFromRawSvg,
  contentResourceFromSvg,
  verifyResourceHash,
} from "./io/resourceHash";
export {
  parseToolsFile,
  serializeToolsFile,
  suggestedToolsFileName,
  toolSetApproxBytes,
  toolSetForExport,
  toolsFileApproxBytes,
  TOOLS_FILE_MAX_BYTES,
  TOOLS_FILE_V2_MAX_BYTES,
  type ParsedToolsFile,
  type ToolsFile,
  type ToolSetExportSummary,
} from "./io/toolsFile";
export { createToolSet, freeSetName, moveSetOrder, orderedSets } from "./model/set";
export {
  DEFAULT_SOURCE_SELECTION,
  favouriteTools,
  normalizeSourceSelection,
  searchTools,
  setsForSource,
  sourceSelectionLabel,
  toolMatchesSearch,
  type SourceSelection,
  type ToolChestSource,
  type ToolSearchHit,
} from "./model/sourceFilter";
export { buildToolFromItem, itemTemplateOf, toolTypeForItem } from "./model/fromItem";
export { armPlanFor, buildPlacedCopyItem, translatedCopyPoints } from "./model/place";
export {
  canonicalizeTokenTemplate,
  dynamicTextForPlacement,
  localizedTokenName,
  localizeTokenTemplate,
  refreshedDynamicText,
  resolveTokenTemplate,
  templateHasTokens,
  templateNeedsUser,
  type TokenValues,
} from "./model/tokens";
export { resolveTemplateRef, templateRefResolves } from "./model/templateRefs";
export {
  copySetPlan,
  diffCopy,
  diffIsEmpty,
  duplicateSetPlan,
  findCopyConflict,
  resolveConflictName,
  type CopyConflictChoice,
  type CopyPlan,
  type UpdateCopyDiff,
} from "./model/copyPlan";
export { validateToolSets } from "./model/validate";
export { TOOL_TYPE_META, canvasToolFor, layerKindForTool } from "./model/tool";

export {
  addSvgFilesToSet,
  itemIsSvgAsset,
  saveSvgSelectionAsTool,
  selectedItemIsSvgAsset,
  selectedSvgCanBecomeTool,
  updateSvgToolFromSelection,
  type SaveSvgToolRequest,
  type SvgToolAddResult,
  type SvgToolAddStatus,
} from "./svgTools";
export * from "./rawSvgTools";
export { rawSvgRejectionMessage, svgRejectionMessage } from "./svgRejection";
export { addSvgFilesWithDialog, openAddSvgToolsFlow, showSvgToolResults } from "./ui/svgToolDialog";
export { svgArtworkPreview } from "./ui/svgPreview";
export { svgOverrideControls } from "./ui/svgOverridesBar";
export {
  armedSvgSettings,
  setArmedSvgOpacity,
  setArmedSvgRotation,
  setArmedSvgSize,
} from "./svgOverrides";
export { resolveSvgToolResource, svgToolResourceMissing } from "./svgResources";
export {
  ingestSvgToolInput,
  type SvgToolInput,
  type SvgToolIntakeResult,
} from "./io/svgToolIntake";
export * from "./io/rawSvgToolIntake";
export {
  cachedSvgThumbnail,
  clearSvgThumbnailMemoryForTests,
  generateSvgThumbnail,
} from "./io/svgThumbnails";
export {
  buildSvgToolFromItem,
  buildSvgToolFromResource,
  isUsableSvgResource,
  svgArtworkFromAsset,
  svgPayloadFromItem,
  svgResourceDefaultSize,
  svgResourceFromAsset,
  svgToolResourceRef,
} from "./model/svgTool";
export {
  buildRawSvgToolFromItem,
  buildRawSvgToolFromResource,
  isUsableRawSvgResource,
  rawSvgPayloadFromItem,
  rawSvgResourceDefaultSize,
  rawSvgResourceFromAsset,
  rawSvgToolResourceRef,
  type BuildRawSvgToolOptions,
  type RawSvgToolResourceRef,
} from "./model/rawSvgTool";
export {
  buildPlacedSvgItem,
  clearSvgOverrides,
  createArmedSvgState,
  effectiveSvgSettings,
  setSvgOpacityOverride,
  setSvgRotationOverride,
  setSvgSizeOverride,
  svgOverrideKeys,
  svgPlacementPoints,
  SVG_ITEM_COLOR,
  type ArmedSvgState,
  type SvgToolOverrideKey,
  type SvgToolOverrides,
  type SvgToolSettings,
} from "./model/svgPlacement";
export {
  sanitizeSvgBytes,
  sanitizeSvgText,
  type SvgSanitizeError,
  type SvgSanitizeResult,
} from "../../model/svgSanitize";
export {
  applyFieldSetToolToProject,
  previewFieldSetToolForProject,
  saveFieldSetTool,
  type FieldSetApplyFailure,
  type FieldSetApplyOutcome,
  type SaveFieldSetToolRequest,
} from "./fieldSetTools";
export {
  openFieldSetToolSaveDialog,
  type FieldSetSaveDialogOptions,
} from "./ui/fieldSetSaveDialog";
export { openFieldSetApplyDialog } from "./ui/fieldSetApplyDialog";
export {
  buildFieldSetToolSnapshot,
  validateFieldSetToolSnapshot,
  type FieldSetSnapshotProblem,
} from "./model/fieldSetSnapshot";
export {
  buildFieldSetTool,
  executeFieldSetToolApply,
  fieldSetToolApplyBlocked,
  fieldSetToolSummary,
  previewFieldSetToolApply,
  visibleFieldSetToolConflicts,
  type BuildFieldSetToolOptions,
  type FieldSetFieldLimit,
  type FieldSetToolApplyOptions,
  type FieldSetToolApplyPreview,
  type FieldSetToolExecuteResult,
} from "./model/fieldSetTool";
