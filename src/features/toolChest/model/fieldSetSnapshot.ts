import { cloneValue } from "../../../model/fieldApplyContent";
import {
  FIELD_KEY_PATTERN,
  FIELD_MAX_COUNT,
  fieldHasOptions,
  isCustomValueForField,
  isFieldScope,
  isFieldType,
} from "../../../model/fields";
import type { CustomValue, FieldDefinition, FieldSet, Project } from "../../../model/types";
import type { ToolFieldSetSnapshot } from "../../../model/types";

/**
 * Pure snapshot builder and validator for the field-set tool (Phase 2D).
 * A snapshot is a by-value copy of one project field set and its member field
 * definitions (options, applies-to rules and defaults included). Later edits
 * to the project never change the snapshot and applying it never mutates the
 * snapshot. Validation is strict: a malformed snapshot is reported and blocks
 * apply with an explanation instead of being partially repaired.
 */

export type FieldSetSnapshotProblem =
  | "invalidSnapshotShape"
  | "invalidSnapshotFields"
  | "invalidSnapshotSets"
  | "invalidSnapshotDefaults";

const FIELD_SET_SNAPSHOT_MAX_FIELD_SETS = 100;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Builds a version-1 `ToolFieldSetSnapshot` from one project field set.
 * Member definitions are copied in project order; the field set keeps its
 * member order. Returns null when the field set or its usable member fields
 * are missing.
 */
export function buildFieldSetToolSnapshot(
  project: Project,
  fieldSetId: string,
): ToolFieldSetSnapshot | null {
  const set = project.fieldSets.find((entry) => entry.id === fieldSetId);
  if (!set) return null;
  const memberIds = new Set(set.fieldIds);
  const fields = project.fieldDefinitions
    .filter((field) => field.scope === set.scope && memberIds.has(field.id))
    .map((field) => cloneValue(field));
  if (!fields.length) return null;
  const included = new Set(fields.map((field) => field.id));
  const snapshotSet: FieldSet = cloneValue(set);
  snapshotSet.fieldIds = snapshotSet.fieldIds.filter((id) => included.has(id));
  if (!snapshotSet.fieldIds.length) snapshotSet.fieldIds = fields.map((field) => field.id);
  const defaults: Record<string, CustomValue> = {};
  for (const field of fields) {
    if (field.defaultValue !== undefined) defaults[field.id] = cloneValue(field.defaultValue);
  }
  return {
    version: 1,
    name: set.name.trim().slice(0, 120),
    fieldDefinitions: fields,
    fieldSets: [snapshotSet],
    defaults,
  };
}

function validOptions(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  for (const entry of value) {
    if (!isPlainObject(entry)) return false;
    if (typeof entry.id !== "string" || !entry.id.trim()) return false;
    if (typeof entry.label !== "string" || !entry.label.trim()) return false;
    if (ids.has(entry.id)) return false;
    ids.add(entry.id);
  }
  return true;
}

function validAppliesTo(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of ["itemKinds", "spaceKinds", "categoryIds", "countTypes"]) {
    const entries = value[key];
    if (entries === undefined) continue;
    if (!Array.isArray(entries) || !entries.every((entry) => typeof entry === "string")) {
      return false;
    }
  }
  return true;
}

function validValidation(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  for (const key of ["min", "max", "maxLength"]) {
    const entry = value[key];
    if (entry !== undefined && (typeof entry !== "number" || !Number.isFinite(entry))) return false;
  }
  return true;
}

function validFieldDefinition(value: unknown): FieldDefinition | null {
  if (!isPlainObject(value)) return null;
  if (typeof value.id !== "string" || !value.id.trim()) return null;
  if (typeof value.key !== "string" || !FIELD_KEY_PATTERN.test(value.key)) return null;
  if (typeof value.label !== "string" || !value.label.trim()) return null;
  if (!isFieldType(value.type) || !isFieldScope(value.scope)) return null;
  if (typeof value.order !== "number" || !Number.isFinite(value.order)) return null;
  const hasOptions = fieldHasOptions(value);
  if (value.options !== undefined) {
    if (!validOptions(value.options)) return null;
  }
  if (hasOptions && (!Array.isArray(value.options) || !value.options.length)) return null;
  if (!hasOptions && value.options !== undefined) return null;
  if (value.appliesTo !== undefined && !validAppliesTo(value.appliesTo)) return null;
  if (value.validation !== undefined && !validValidation(value.validation)) return null;
  const field = value as unknown as FieldDefinition;
  if (field.defaultValue !== undefined && !isCustomValueForField(field.defaultValue, field)) {
    return null;
  }
  if (value.description !== undefined && typeof value.description !== "string") {
    return null;
  }
  if (value.required !== undefined && typeof value.required !== "boolean") return null;
  if (value.unit !== undefined && typeof value.unit !== "string") return null;
  return field;
}

function isCustomValueShape(value: unknown): value is CustomValue {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    (Array.isArray(value) && value.every((entry) => typeof entry === "string"))
  );
}

/**
 * Validates a raw snapshot against the schema 31 `ToolFieldSetSnapshot`
 * shape plus the strict rules apply needs (unique field ids and scope+key,
 * valid field set references, type-correct defaults). Returns de-duplicated
 * problem codes; an empty list means the snapshot is usable.
 */
export function validateFieldSetToolSnapshot(value: unknown): FieldSetSnapshotProblem[] {
  const problems = new Set<FieldSetSnapshotProblem>();
  if (!isPlainObject(value)) return ["invalidSnapshotShape"];
  if (value.version !== 1 || typeof value.name !== "string" || !value.name.trim()) {
    problems.add("invalidSnapshotShape");
  }
  if (
    !Array.isArray(value.fieldDefinitions) ||
    !Array.isArray(value.fieldSets) ||
    !isPlainObject(value.defaults)
  ) {
    problems.add("invalidSnapshotShape");
    return [...problems];
  }
  if (
    value.fieldDefinitions.length > FIELD_MAX_COUNT ||
    value.fieldSets.length > FIELD_SET_SNAPSHOT_MAX_FIELD_SETS
  ) {
    problems.add("invalidSnapshotShape");
  }
  const definitions = new Map<string, FieldDefinition>();
  const keys = new Set<string>();
  for (const entry of value.fieldDefinitions) {
    const field = validFieldDefinition(entry);
    if (!field) {
      problems.add("invalidSnapshotFields");
      continue;
    }
    const key = `${field.scope}:${field.key}`;
    if (definitions.has(field.id) || keys.has(key)) {
      problems.add("invalidSnapshotFields");
      continue;
    }
    definitions.set(field.id, field);
    keys.add(key);
  }
  const setIds = new Set<string>();
  for (const entry of value.fieldSets) {
    if (!isPlainObject(entry)) {
      problems.add("invalidSnapshotSets");
      continue;
    }
    const id = typeof entry.id === "string" ? entry.id.trim() : "";
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    if (!id || !name || setIds.has(id) || !isFieldScope(entry.scope)) {
      problems.add("invalidSnapshotSets");
      continue;
    }
    setIds.add(id);
    const fieldIds = entry.fieldIds;
    const seen = new Set<string>();
    if (!Array.isArray(fieldIds)) {
      problems.add("invalidSnapshotSets");
      continue;
    }
    for (const fieldId of fieldIds) {
      if (typeof fieldId !== "string" || seen.has(fieldId)) {
        problems.add("invalidSnapshotSets");
        continue;
      }
      seen.add(fieldId);
      const field = definitions.get(fieldId);
      if (!field || field.scope !== entry.scope) problems.add("invalidSnapshotSets");
    }
    if (entry.description !== undefined && typeof entry.description !== "string") {
      problems.add("invalidSnapshotSets");
    }
  }
  const defaults = value.defaults;
  if (Object.keys(defaults).length > FIELD_MAX_COUNT) problems.add("invalidSnapshotDefaults");
  for (const [fieldId, entry] of Object.entries(defaults)) {
    const field = definitions.get(fieldId);
    if (!field || !isCustomValueShape(entry) || !isCustomValueForField(entry, field)) {
      problems.add("invalidSnapshotDefaults");
    }
  }
  return [...problems];
}
