/**
 * Shared vocabulary for field and field-set conflict planning (takeoff
 * templates and field-set tools). A conflict is answered per entity with
 * `existing` (reuse the project definition unchanged) or `create` (add a
 * fresh-id copy with a unique label and key). An unresolved reference has no
 * valid answer.
 */

import type { FieldDefinition, FieldSet, Project } from "./types";

export type FieldApplyKind = "fieldDefinition" | "fieldSet";

export type FieldApplyConflictReason =
  | "same-id-different-content"
  | "same-key-different-content"
  | "same-label-different-content"
  | "unresolved-reference";

export interface FieldApplyReuse {
  kind: FieldApplyKind;
  snapshotId: string;
  projectId: string;
}

export interface FieldApplyConflict {
  kind: FieldApplyKind;
  snapshotId: string;
  /** The conflicting project definition, when there is one. */
  projectId?: string;
  /** Display label of the snapshot definition, for the confirming UI. */
  label?: string;
  reason: FieldApplyConflictReason;
}

export type FieldApplyConflictChoice = "existing" | "create";

/** Stable map key for one conflict choice: kind and snapshot id. */
export function fieldApplyConflictKey(kind: FieldApplyKind, snapshotId: string): string {
  return `${kind}:${snapshotId}`;
}

export interface FieldPlanContext {
  project: Project;
  fieldDefinitions: readonly FieldDefinition[];
  fieldSets: readonly FieldSet[];
  resolveCategoryRef: (id: string) => string | undefined;
  resolveCountTypeRef: (id: string) => string | undefined;
  freshId: (kind: "fieldDefinition" | "fieldSet", prefix: string) => string;
  choiceFor: (
    kind: "fieldDefinition" | "fieldSet",
    snapshotId: string,
  ) => FieldApplyConflictChoice | undefined;
}

export interface FieldPlanResult {
  reuse: FieldApplyReuse[];
  conflicts: FieldApplyConflict[];
  createdFieldDefinitions: FieldDefinition[];
  createdFieldSets: FieldSet[];
  idMap: { fieldDefinitions: Record<string, string>; fieldSets: Record<string, string> };
  resolveFieldRef: (fieldId: string, scope: string) => string | undefined;
}
