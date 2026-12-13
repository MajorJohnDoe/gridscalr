/**
 * Public surface of the takeoff-templates feature (schema 29). Phase 1 is the
 * pure model only: snapshot building from a project and apply planning
 * against a project. The template wizard UI lands in a later phase.
 */
export { applyPlan, createTakeoffTemplate, snapshotFromProject } from "./model";
export type {
  ApplyTakeoffTemplateOptions,
  TakeoffTemplateApplyPlan,
  TakeoffTemplateConflict,
  TakeoffTemplateConflictReason,
  TakeoffTemplateCreateOptions,
  TakeoffTemplateCreations,
  TakeoffTemplateEntityKind,
  TakeoffTemplateIdMap,
  TakeoffTemplateReuse,
  TakeoffTemplateSelection,
} from "./model";
