/**
 * Pure takeoff-template model: snapshot building and apply planning. No UI,
 * no IO and no project mutation — the caller owns applying a plan in one
 * undo step.
 */
export { createTakeoffTemplate, snapshotFromProject } from "./model/snapshot";
export type { TakeoffTemplateCreateOptions, TakeoffTemplateSelection } from "./model/snapshot";
export { applyPlan } from "./model/apply";
export type {
  ApplyTakeoffTemplateOptions,
  TakeoffTemplateApplyPlan,
  TakeoffTemplateConflict,
  TakeoffTemplateConflictReason,
  TakeoffTemplateCreations,
  TakeoffTemplateEntityKind,
  TakeoffTemplateIdMap,
  TakeoffTemplateReuse,
} from "./model/applyTypes";
