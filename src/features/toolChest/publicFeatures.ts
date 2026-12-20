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

export {
  addToolTagForHome,
  copyToolsForHome,
  deleteToolsForHome,
  renameToolForHome,
  reorderToolsForHome,
  setToolsFavouriteForHome,
  transferToolsForHome,
  type ToolTransferRequest,
} from "./managerActions";
