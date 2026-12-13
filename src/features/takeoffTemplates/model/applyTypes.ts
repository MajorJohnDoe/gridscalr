import type {
  Category,
  CountTypeDef,
  FieldDefinition,
  FieldSet,
  QuantitySettings,
  ScheduleDefinition,
  SummarySettings,
} from "../../../model/types";

/**
 * Apply-plan vocabulary. See `apply.ts` for the matching rules: identity is
 * a stable id/key per kind, never localized label text.
 */

export type TakeoffTemplateEntityKind =
  | "category"
  | "countType"
  | "fieldDefinition"
  | "fieldSet"
  | "schedule"
  | "summary"
  | "quantitySettings";

export type TakeoffTemplateConflictReason =
  | "same-id-different-content"
  | "same-key-different-content"
  | "same-label-different-content"
  | "unresolved-reference";

export interface TakeoffTemplateReuse {
  kind: TakeoffTemplateEntityKind;
  snapshotId: string;
  projectId: string;
}

export interface TakeoffTemplateConflict {
  kind: TakeoffTemplateEntityKind;
  snapshotId: string;
  /** The conflicting project definition, when there is one. */
  projectId?: string;
  /** Display label of the snapshot definition, for the confirming UI. */
  label?: string;
  reason: TakeoffTemplateConflictReason;
}

/**
 * The user's answer to one conflict (see {@link takeoffTemplateConflictKey}):
 * reuse the existing project definition unchanged, or create the template's
 * definition anyway under a fresh id and an auto-unique label.
 */
export type TakeoffTemplateConflictChoice = "existing" | "create";

/** Stable map key for one conflict choice: kind and snapshot id. */
export function takeoffTemplateConflictKey(
  kind: TakeoffTemplateEntityKind,
  snapshotId: string,
): string {
  return `${kind}:${snapshotId}`;
}

export interface TakeoffTemplateCreations {
  categories: Category[];
  countTypes: CountTypeDef[];
  fieldDefinitions: FieldDefinition[];
  fieldSets: FieldSet[];
  schedules: ScheduleDefinition[];
  /**
   * Full replacement rows for categories/count types that are reused by
   * stable id or slot key but whose settings (waste, rounding, summary role)
   * the template changes. The row keeps the project's id and display name.
   */
  categoryUpdates: Category[];
  countTypeUpdates: CountTypeDef[];
  summary?: SummarySettings;
  quantitySettings?: QuantitySettings;
}

export interface TakeoffTemplateIdMap {
  categories: Record<string, string>;
  countTypes: Record<string, string>;
  fieldDefinitions: Record<string, string>;
  fieldSets: Record<string, string>;
  schedules: Record<string, string>;
}

export interface TakeoffTemplateApplyPlan {
  reuse: TakeoffTemplateReuse[];
  create: TakeoffTemplateCreations;
  conflicts: TakeoffTemplateConflict[];
  /** Snapshot id -> project id for every reused or created definition. */
  idMap: TakeoffTemplateIdMap;
}

export interface ApplyTakeoffTemplateOptions {
  createId?: (prefix: string) => string;
  /**
   * Per-conflict answers keyed by {@link takeoffTemplateConflictKey}. A
   * conflict without an answer stays in the plan's `conflicts` and blocks
   * execution; `unresolved-reference` conflicts have no valid answer.
   */
  conflictChoices?: Readonly<Record<string, TakeoffTemplateConflictChoice>>;
}
