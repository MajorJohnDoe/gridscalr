/**
 * Pure takeoff-template model: snapshot building, apply planning and
 * execution. No UI and no IO — execution mutates only the project it is
 * handed, so the caller can wrap it in exactly one store mutation.
 */
export { createTakeoffTemplate, snapshotFromProject } from "./model/snapshot";
export type { TakeoffTemplateCreateOptions, TakeoffTemplateSelection } from "./model/snapshot";
export { applyPlan } from "./model/apply";
export type {
  ApplyTakeoffTemplateOptions,
  TakeoffTemplateApplyPlan,
  TakeoffTemplateConflict,
  TakeoffTemplateConflictChoice,
  TakeoffTemplateConflictReason,
  TakeoffTemplateCreations,
  TakeoffTemplateEntityKind,
  TakeoffTemplateIdMap,
  TakeoffTemplateReuse,
} from "./model/applyTypes";
export { takeoffTemplateConflictKey } from "./model/applyTypes";
export { executeTakeoffTemplate, removeTakeoffTemplate } from "./model/execute";
export type {
  ExecuteTakeoffTemplateOptions,
  ExecuteTakeoffTemplateResult,
  TakeoffTemplateCustomAdditions,
  TakeoffTemplateCustomField,
} from "./model/execute";
export { planSaveAsTemplate, storeTemplateInProject } from "./model/saveAsPlan";
export type {
  SaveAsDestinationAction,
  SaveAsTemplatePlan,
  TakeoffTemplateDestination,
} from "./model/saveAsPlan";
export {
  compatibleToolChestTargets,
  defaultToolChestTarget,
  toolChestTargetFromKey,
  toolChestTargetKey,
  toolTemplateRefForTarget,
} from "./model/saveAsToolChest";
export type { ToolChestTarget, ToolChestTargetSource } from "./model/saveAsToolChest";
