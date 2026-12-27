/**
 * Public surface of the unified takeoff workspace foundation. The workspace is
 * one window with Mängdscheman, Beställning and Utrymmen plus the secondary
 * Definitioner area (Objekt, Fält, Nyckeltal; no Schema tab). This layer owns
 * the pure navigation, alias and session model plus the full-window shell,
 * Definitioner host and controller; UI and controller layers import only this
 * index.
 */
export {
  DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
  DEFAULT_TAKEOFF_WORKSPACE_VIEW,
  TAKEOFF_DEFINITIONS_SECTIONS,
  TAKEOFF_PRIMARY_VIEWS,
  TAKEOFF_WORKSPACE_FOCUS_CONTROLS,
  TAKEOFF_WORKSPACE_VIEWS,
  defaultTakeoffWorkspaceTarget,
  isTakeoffDefinitionsSection,
  isTakeoffPrimaryView,
  isTakeoffWorkspaceFocusControl,
  isTakeoffWorkspaceView,
  normalizeTakeoffWorkspaceTarget,
  sameTakeoffWorkspaceTarget,
  takeoffWorkspaceTargetKey,
  type TakeoffDefinitionsSection,
  type TakeoffDefinitionsTarget,
  type TakeoffPrimaryView,
  type TakeoffPrimaryViewTarget,
  type TakeoffWorkspaceFocusControl,
  type TakeoffWorkspaceTarget,
  type TakeoffWorkspaceTargetHints,
  type TakeoffWorkspaceTargetInput,
  type TakeoffWorkspaceView,
} from "./model/navigation";
export {
  LEGACY_TAKEOFF_SETTINGS_TABS,
  legacyOrderTarget,
  legacySpacesTarget,
  legacyTakeoffSettingsTarget,
  legacyWorkspaceTarget,
  type LegacySpacesTargetOptions,
  type LegacyTakeoffSettingsTab,
  type LegacyTakeoffSettingsTarget,
} from "./model/aliases";
export {
  defaultExpandedSpaceIds,
  defaultSelectedSpaceId,
  expandSpaceAncestors,
  newSpaceDraftContext,
  resolveSpaceSelection,
  spaceMatchesQuery,
  spaceParentIds,
  spaceTreeAncestorIds,
  visibleSpaceTree,
  type TakeoffSpaceTreeOptions,
  type TakeoffSpaceTreeRow,
} from "./model/spaces";
export {
  activeTakeoffWorkspaceTarget,
  applyTakeoffScheduleSessionChange,
  applyTakeoffWorkspaceTarget,
  cloneTakeoffWorkspaceSessionState,
  createTakeoffWorkspaceSessionState,
  resetTakeoffWorkspaceScheduleView,
  resolveTakeoffWorkspaceScheduleSelection,
  selectTakeoffWorkspaceRow,
  selectTakeoffWorkspaceRows,
  selectTakeoffWorkspaceSchedule,
  setTakeoffWorkspaceDefinitionsFieldsFilter,
  setTakeoffWorkspaceDefinitionsFilter,
  setTakeoffWorkspaceOrderKpiTrace,
  setTakeoffWorkspaceOrderSelection,
  selectTakeoffWorkspaceOrderRow,
  setTakeoffWorkspaceRailSearch,
  setTakeoffWorkspaceScheduleView,
  syncTakeoffWorkspaceSession,
  takeoffWorkspaceProjectIdentity,
  toggleTakeoffWorkspaceCollapsedGroup,
  type TakeoffScheduleSessionChange,
  type TakeoffWorkspaceProjectIdentitySource,
  type TakeoffWorkspaceSessionState,
} from "./model/session";
export {
  cloneTakeoffFieldsFilter,
  cloneTakeoffObjectsFilter,
  createTakeoffFieldsFilter,
  createTakeoffObjectsFilter,
  isTakeoffFieldsScopeFilter,
  isTakeoffObjectsKindFilter,
  type TakeoffFieldsFilter,
  type TakeoffFieldsScopeFilter,
  type TakeoffObjectsFilter,
  type TakeoffObjectsKindFilter,
} from "./model/sessionFields";
export {
  definitionerFieldExists,
  definitionerObjectExists,
  fieldScopeLabel,
  fieldsScopeOptions,
  filterTakeoffDefinitionerFields,
  filterTakeoffDefinitionerObjects,
  isFilteredFields,
  resolveDefinitionerSelection,
  selectTakeoffWorkspaceDefinitionsField,
  selectTakeoffWorkspaceDefinitionsObject,
  takeoffDefinitionerFieldRow,
  takeoffDefinitionerFieldSets,
  takeoffDefinitionerObjectRow,
  type TakeoffDefinitionerFieldRow,
  type TakeoffDefinitionerFieldSetRow,
  type TakeoffDefinitionerObjectKind,
  type TakeoffDefinitionerObjectRow,
} from "./model/fields";
export {
  definitionerCardExists,
  resolveTakeoffDefinitionerCardSelection,
  selectTakeoffWorkspaceDefinitionsCard,
  takeoffDefinitionerBuiltInCards,
  takeoffDefinitionerCardInspector,
  takeoffDefinitionerCustomCards,
  takeoffDefinitionerOpenSpacesTarget,
  type TakeoffDefinitionerBuiltInCard,
  type TakeoffDefinitionerCardFeedSource,
  type TakeoffDefinitionerCardInspector,
  type TakeoffDefinitionerCustomCard,
} from "./model/cards";
export {
  resolveTakeoffWorkspaceRowSelection,
  takeoffWorkspaceSelectableRowIds,
} from "./model/selection";
export type { ScheduleViewFilterKey, ScheduleViewState } from "../../model/scheduleView";
export { SCHEDULE_VIEW_MISSING_SPACE } from "../../model/scheduleView";
export {
  takeoffWorkspaceDefinitionsCounts,
  takeoffWorkspaceProjectSummary,
  type TakeoffWorkspaceDefinitionsCounts,
  type TakeoffWorkspaceProjectSummary,
} from "./model/summary";
export {
  takeoffWorkspaceReadiness,
  type TakeoffReadinessAction,
  type TakeoffReadinessMissingAreaRoom,
  type TakeoffReadinessMissingScalePage,
  type TakeoffReadinessMissingSpaceItem,
  type TakeoffWorkspaceReadiness,
} from "./model/readiness";
export {
  TAKEOFF_ORDER_KPI_TRACE_KINDS,
  TAKEOFF_QUANTITY_EXPORT_KINDS,
  buildTakeoffOrderTrace,
  quantityRowKey,
  revalidateTakeoffOrderKpiTrace,
  sanitizeTakeoffOrderKpiTrace,
  sanitizeTakeoffOrderRowKey,
  takeoffOrderDrawingAction,
  takeoffOrderKpiTraceFromRequest,
  takeoffOrderObjectAction,
  takeoffOrderTraceActions,
  takeoffOrderTraceRequest,
  type TakeoffOrderActionReason,
  type TakeoffOrderDrawingAction,
  type TakeoffOrderItemTarget,
  type TakeoffOrderKpiTrace,
  type TakeoffOrderKpiTraceKind,
  type TakeoffOrderObjectAction,
  type TakeoffOrderSelectionState,
  type TakeoffOrderTrace,
  type TakeoffOrderTraceActions,
  type TakeoffOrderTraceInput,
  type TakeoffQuantityExportKind,
} from "./model/order";
export { takeoffRowSpaceLinkEligibility, takeoffWorkspaceRowUnderlag } from "./model/underlag";
export {
  takeoffSpaceInspector,
  type TakeoffSpaceInspectorCandidate,
  type TakeoffSpaceInspectorEntryContext,
  type TakeoffSpaceInspectorLink,
  type TakeoffSpaceInspectorModel,
} from "./model/spaceInspector";
export {
  runTakeoffSpaceInspectorLink,
  runTakeoffSpaceInspectorUnlink,
} from "./controllerSpacesInspector";
export {
  takeoffRowUnderlagActions,
  type TakeoffRowUnderlagAction,
  type TakeoffRowUnderlagActionDisabledReason,
  type TakeoffRowUnderlagActionId,
  type TakeoffRowUnderlagPropertiesAction,
  type TakeoffRowUnderlagRevealAction,
  type TakeoffRowUnderlagSpaceAction,
} from "./model/underlagActions";
export type * from "./model/underlag";
export {
  applyTakeoffRowSpaceLink,
  applyTakeoffRowSpaceLinkPlan,
  planTakeoffRowSpaceLink,
  takeoffRowSpaceLinkControl,
  takeoffRowSpaceLinkOptions,
  type TakeoffRowSpaceLinkApplyOutcome,
  type TakeoffRowSpaceLinkControl,
  type TakeoffRowSpaceLinkInput,
  type TakeoffRowSpaceLinkPlan,
  type TakeoffRowSpaceLinkRefusalReason,
  type TakeoffSpaceLinkOption,
} from "./model/underlagSpaceLink";
export {
  attachTakeoffWorkspace,
  closeTakeoffWorkspace,
  isTakeoffWorkspaceOpen,
  openTakeoffWorkspace,
  type TakeoffWorkspaceController,
} from "./controller";
export type { TakeoffWorkspaceHost, TakeoffWorkspaceHostActions } from "./host";
