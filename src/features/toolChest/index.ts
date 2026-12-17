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
