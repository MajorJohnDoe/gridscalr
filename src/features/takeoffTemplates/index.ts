/**
 * Public surface of the takeoff-templates feature (schema 29): the pure
 * snapshot/apply/execute model, the factory catalogue, the wizard UI and
 * save-as-template. Other modules import only this index.
 */
export {
  applyPlan,
  createTakeoffTemplate,
  executeTakeoffTemplate,
  planSaveAsTemplate,
  compatibleToolChestTargets,
  defaultToolChestTarget,
  removeTakeoffTemplate,
  snapshotFromProject,
  storeTemplateInProject,
  takeoffTemplateConflictKey,
  toolChestTargetFromKey,
  toolChestTargetKey,
  toolTemplateRefForTarget,
} from "./model";
export type {
  ApplyTakeoffTemplateOptions,
  ExecuteTakeoffTemplateOptions,
  ExecuteTakeoffTemplateResult,
  SaveAsDestinationAction,
  SaveAsTemplatePlan,
  TakeoffTemplateApplyPlan,
  TakeoffTemplateConflict,
  TakeoffTemplateConflictChoice,
  TakeoffTemplateConflictReason,
  TakeoffTemplateCreateOptions,
  TakeoffTemplateCreations,
  TakeoffTemplateCustomAdditions,
  TakeoffTemplateCustomField,
  TakeoffTemplateDestination,
  TakeoffTemplateEntityKind,
  TakeoffTemplateIdMap,
  TakeoffTemplateReuse,
  TakeoffTemplateSelection,
  ToolChestTarget,
  ToolChestTargetSource,
} from "./model";
export { factoryTakeoffTemplates } from "./factory";
export type { FactoryTakeoffTemplate } from "./factory";
export {
  openSaveAsTemplateDialog,
  openTakeoffTemplateWizard,
  type TakeoffTemplateWizardInitial,
} from "./ui";
