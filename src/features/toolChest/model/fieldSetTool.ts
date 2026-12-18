import { cloneValue } from "../../../model/fieldApplyContent";
import { planFieldsAndSets } from "../../../model/fieldApply";
import {
  fieldApplyConflictKey,
  type FieldApplyConflict,
  type FieldApplyConflictChoice,
  type FieldPlanResult,
} from "../../../model/fieldApplyTypes";
import { FIELD_MAX_COUNT } from "../../../model/fields";
import { makeId } from "../../../model/ids";
import type { Project, ToolChestTool, ToolFieldSetSnapshot } from "../../../model/types";
import { validateFieldSetToolSnapshot, type FieldSetSnapshotProblem } from "./fieldSetSnapshot";

/**
 * Pure model for field-set tools (Phase 2D). A tool stores a by-value
 * `ToolFieldSetSnapshot` and applies it through the shared
 * `planFieldsAndSets` conflict engine. Applying only creates missing field
 * definitions and field sets; it never writes item/space values or changes an
 * existing project definition.
 */

export interface FieldSetToolApplyOptions {
  createId?: (prefix: string) => string;
  conflictChoices?: Readonly<Record<string, FieldApplyConflictChoice>>;
}

export interface FieldSetFieldLimit {
  current: number;
  create: number;
  limit: number;
}

export interface FieldSetToolApplyPreview {
  snapshot: ToolFieldSetSnapshot | null;
  problems: FieldSetSnapshotProblem[];
  plan: FieldPlanResult | null;
  fieldLimit: FieldSetFieldLimit | null;
}

export interface FieldSetToolExecuteResult {
  applied: boolean;
  changed: boolean;
  preview: FieldSetToolApplyPreview;
}

export interface BuildFieldSetToolOptions {
  id: string;
  name: string;
  now: string;
  tags?: readonly string[];
  favorite?: boolean;
}

/** Builds an apply-mode field-set tool carrying an independent snapshot copy. */
export function buildFieldSetTool(
  snapshot: ToolFieldSetSnapshot,
  options: BuildFieldSetToolOptions,
): ToolChestTool | null {
  const name = options.name.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!name || !snapshot?.name?.trim()) return null;
  return {
    id: options.id,
    name,
    type: "fieldSet",
    mode: "apply",
    payload: { fieldSet: cloneValue(snapshot) },
    tags: [...(options.tags ?? [])],
    favorite: options.favorite ?? false,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

/** Snapshot name and field count for tile previews; null when missing. */
export function fieldSetToolSummary(
  tool: ToolChestTool,
): { name: string; fieldCount: number } | null {
  if (tool.type !== "fieldSet") return null;
  const snapshot = tool.payload?.fieldSet;
  if (!snapshot || typeof snapshot.name !== "string" || !snapshot.name.trim()) return null;
  const count = Array.isArray(snapshot.fieldDefinitions) ? snapshot.fieldDefinitions.length : 0;
  return { name: snapshot.name, fieldCount: count };
}

/**
 * Plans applying a snapshot to `project` without mutating anything. Conflicts
 * are returned for unanswered and unresolved cases; `conflictChoices` answers
 * them per `fieldApplyConflictKey(kind, snapshotId)`.
 */
export function previewFieldSetToolApply(
  project: Project,
  snapshot: unknown,
  options: FieldSetToolApplyOptions = {},
): FieldSetToolApplyPreview {
  const problems = validateFieldSetToolSnapshot(snapshot);
  if (problems.length) return { snapshot: null, problems, plan: null, fieldLimit: null };
  const valid = snapshot as ToolFieldSetSnapshot;
  const createId = options.createId ?? makeId;
  const used = {
    fieldDefinition: new Set([
      ...project.fieldDefinitions.map((entry) => entry.id),
      ...valid.fieldDefinitions.map((entry) => entry.id),
    ]),
    fieldSet: new Set([
      ...project.fieldSets.map((entry) => entry.id),
      ...valid.fieldSets.map((entry) => entry.id),
    ]),
  };
  const freshId = (kind: "fieldDefinition" | "fieldSet", prefix: string): string => {
    const base = createId(prefix);
    let candidate = base;
    let suffix = 2;
    while (used[kind].has(candidate)) candidate = `${base}_${suffix++}`;
    used[kind].add(candidate);
    return candidate;
  };
  const plan = planFieldsAndSets({
    project,
    fieldDefinitions: valid.fieldDefinitions,
    fieldSets: valid.fieldSets,
    resolveCategoryRef: (id) =>
      project.categories.some((entry) => entry.id === id) ? id : undefined,
    resolveCountTypeRef: (id) =>
      project.countTypes.some((entry) => entry.id === id) ? id : undefined,
    freshId,
    choiceFor: (kind, snapshotId) =>
      options.conflictChoices?.[fieldApplyConflictKey(kind, snapshotId)],
  });
  const current = project.fieldDefinitions.length;
  const create = plan.createdFieldDefinitions.length;
  const fieldLimit =
    current + create > FIELD_MAX_COUNT ? { current, create, limit: FIELD_MAX_COUNT } : null;
  return { snapshot: valid, problems, plan, fieldLimit };
}

/** True when a preview cannot be applied yet (problem, limit, conflict). */
export function fieldSetToolApplyBlocked(preview: FieldSetToolApplyPreview): boolean {
  if (preview.problems.length || preview.fieldLimit || !preview.plan) return true;
  return preview.plan.conflicts.length > 0;
}

/**
 * Conflicts worth showing: a field-set `unresolved-reference` caused solely
 * by an unanswered field conflict is derived and hidden until the field is
 * answered; a genuine unresolved reference still shows when no field conflict
 * remains.
 */
export function visibleFieldSetToolConflicts(
  preview: FieldSetToolApplyPreview,
): FieldApplyConflict[] {
  const conflicts = preview.plan?.conflicts ?? [];
  const hasFieldConflict = conflicts.some((entry) => entry.kind === "fieldDefinition");
  if (!hasFieldConflict) return conflicts;
  return conflicts.filter(
    (entry) => !(entry.kind === "fieldSet" && entry.reason === "unresolved-reference"),
  );
}

/**
 * Applies a snapshot to `project` in place after all conflicts are answered
 * and the snapshot passes validation and the project field cap. Only missing
 * field definitions and field sets are appended; existing definitions, values
 * and defaults stay untouched. Callers wrap this in one store mutation.
 */
export function executeFieldSetToolApply(
  project: Project,
  snapshot: unknown,
  options: FieldSetToolApplyOptions = {},
): FieldSetToolExecuteResult {
  const preview = previewFieldSetToolApply(project, snapshot, options);
  if (fieldSetToolApplyBlocked(preview) || !preview.plan) {
    return { applied: false, changed: false, preview };
  }
  let changed = false;
  if (preview.plan.createdFieldDefinitions.length) {
    project.fieldDefinitions.push(...cloneValue(preview.plan.createdFieldDefinitions));
    changed = true;
  }
  if (preview.plan.createdFieldSets.length) {
    project.fieldSets.push(...cloneValue(preview.plan.createdFieldSets));
    changed = true;
  }
  return { applied: true, changed, preview };
}
