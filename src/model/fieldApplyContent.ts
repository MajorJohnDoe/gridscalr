import type { FieldAppliesTo, FieldDefinition, FieldSet } from "./types";

/**
 * Pure copy and content-equality helpers shared by the takeoff-template apply
 * plan (categories, count types, fields, field sets, schedules) and the
 * field-set tool apply plan. Snapshots are JSON-shaped by-value data, so a
 * JSON round trip is a complete deterministic copy.
 */
export function cloneValue<T>(value: T): T {
  if (value === undefined || value === null) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Canonical JSON with sorted object keys, for content-equality checks. */
export function canonicalJson(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(",")}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>)
    .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
    .sort();
  return `{${keys
    .map(
      (key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`,
    )
    .join(",")}}`;
}

export function sameContent(left: unknown, right: unknown): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

export function labelEquals(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

/**
 * The first free variant of `wanted` among `used` labels (case-insensitive):
 * the label itself, then `wanted 2`, `wanted 3`, … truncated to `maxLength`
 * so the suffixed label still respects the field's own limit.
 */
export function uniqueLabel(used: Iterable<string>, wanted: string, maxLength?: number): string {
  const taken = new Set([...used].map((entry) => entry.toLowerCase()));
  const base = maxLength ? wanted.slice(0, maxLength) : wanted;
  if (!taken.has(base.toLowerCase())) return base;
  let suffix = 2;
  for (;;) {
    const tag = ` ${suffix++}`;
    const head = maxLength ? base.slice(0, Math.max(1, maxLength - tag.length)).trimEnd() : base;
    const candidate = `${head}${tag}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * Content shapes used only for apply-plan equality. Each shape drops the
 * definition's own id (identity is matched separately) and, for fields, the
 * display order, which the project keeps when a field is reused.
 */
export function fieldContent(field: FieldDefinition, appliesTo: FieldAppliesTo | undefined) {
  return {
    key: field.key,
    label: field.label,
    type: field.type,
    scope: field.scope,
    unit: field.unit,
    options: field.options,
    required: field.required,
    defaultValue: field.defaultValue,
    description: field.description,
    appliesTo,
    validation: field.validation,
  };
}

export function fieldSetContent(set: FieldSet, fieldIds: readonly string[]) {
  return {
    name: set.name,
    scope: set.scope,
    fieldIds: [...fieldIds],
    description: set.description,
  };
}
