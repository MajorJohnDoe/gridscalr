import { t, type MessageKey } from "../../../i18n";
import { countCategoryItems } from "../../../model/categories";
import { countTypeItemCount, countTypeLabel } from "../../../model/countTypes";
import { fieldAppliesToLabels } from "../../../model/fields";
import type { FieldDefinition, FieldScope, Project } from "../../../model/types";
import { formatNumber, unitLabel } from "../../../model/units";
import { fieldSetFields, fieldSetsForScope, fieldValueCount, fieldsForScope } from "../../fields";
import { effectiveRounding, effectiveWaste, objectNameMatches } from "../../takeoffSettings";
import { cloneTakeoffWorkspaceSessionState, type TakeoffWorkspaceSessionState } from "./session";
import type {
  TakeoffFieldsFilter,
  TakeoffFieldsScopeFilter,
  TakeoffObjectsFilter,
} from "./sessionFields";

/**
 * Pure row, filter, field-set and selection projections for Definitioner ·
 * Objekt/Fält and the shared Definitions inspector. Every value is derived
 * from the live project and existing rules; nothing here mutates or persists.
 */

export type TakeoffDefinitionerObjectKind = "measured" | "counted";

export interface TakeoffDefinitionerObjectRow {
  id: string;
  kind: TakeoffDefinitionerObjectKind;
  name: string;
  typeLabel: string;
  unitText: string;
  wasteText: string;
  roundingText: string;
  usageCount: number;
  usageText: string;
}

export interface TakeoffDefinitionerFieldRow {
  id: string;
  label: string;
  key: string;
  scope: FieldScope;
  typeLabel: string;
  scopeLabel: string;
  appliesLabels: string[];
  appliesText: string;
  usageCount: number;
  usageText: string;
}

export interface TakeoffDefinitionerFieldSetRow {
  id: string;
  name: string;
  scope: FieldScope;
  scopeLabel: string;
  fieldCount: number;
  fieldLabels: string[];
}

export function fieldScopeLabel(scope: FieldScope): string {
  return t(`fields.scope.${scope}` as MessageKey);
}

function fieldUsageText(
  project: Project,
  field: FieldDefinition,
): {
  count: number;
  text: string;
} {
  const usage = fieldValueCount(project, field.id);
  if (field.scope === "space") {
    return {
      count: usage.spaceCount,
      text: t("takeoffWorkspace.definitions.fields.usageSpace", { count: usage.spaceCount }),
    };
  }
  return {
    count: usage.itemCount,
    text: t("takeoffWorkspace.definitions.fields.usageMeasurement", {
      count: usage.itemCount,
    }),
  };
}

export function takeoffDefinitionerFieldRow(
  project: Project,
  field: FieldDefinition,
): TakeoffDefinitionerFieldRow {
  const appliesLabels = fieldAppliesToLabels(project, field);
  const appliesText = appliesLabels.length
    ? appliesLabels.join(", ")
    : t(
        field.scope === "space"
          ? "takeoffWorkspace.definitions.fields.appliesAllSpace"
          : "takeoffWorkspace.definitions.fields.appliesAllMeasurement",
      );
  const usage = fieldUsageText(project, field);
  return {
    id: field.id,
    label: field.label,
    key: field.key,
    scope: field.scope,
    typeLabel: t(`fields.type.${field.type}` as MessageKey),
    scopeLabel: fieldScopeLabel(field.scope),
    appliesLabels,
    appliesText,
    usageCount: usage.count,
    usageText: usage.text,
  };
}

function fieldMatchesFilter(
  row: TakeoffDefinitionerFieldRow,
  field: FieldDefinition,
  filter: TakeoffFieldsFilter,
): boolean {
  if (filter.scope !== "all" && row.scope !== filter.scope) return false;
  const needle = filter.search.trim().toLowerCase();
  if (!needle) return true;
  return [
    row.label,
    row.key,
    row.typeLabel,
    row.scopeLabel,
    row.appliesText,
    row.usageText,
    field.description ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .includes(needle);
}

/** Field rows in measurement-then-space saved order under the session filter. */
export function filterTakeoffDefinitionerFields(
  project: Project,
  filter: TakeoffFieldsFilter,
): TakeoffDefinitionerFieldRow[] {
  const scopeOrder: readonly FieldScope[] = ["measurement", "space"];
  const rows: TakeoffDefinitionerFieldRow[] = [];
  for (const scope of scopeOrder) {
    if (filter.scope !== "all" && filter.scope !== scope) continue;
    for (const field of fieldsForScope(project, scope)) {
      const row = takeoffDefinitionerFieldRow(project, field);
      if (fieldMatchesFilter(row, field, filter)) rows.push(row);
    }
  }
  return rows;
}

export function takeoffDefinitionerFieldSets(project: Project): TakeoffDefinitionerFieldSetRow[] {
  const sets = [
    ...fieldSetsForScope(project, "measurement"),
    ...fieldSetsForScope(project, "space"),
  ];
  return sets.map((set) => ({
    id: set.id,
    name: set.name,
    scope: set.scope,
    scopeLabel: fieldScopeLabel(set.scope),
    fieldCount: set.fieldIds.length,
    fieldLabels: fieldSetFields(project, set.id).map((field) => field.label),
  }));
}

export function isFilteredFields(project: Project, filter: TakeoffFieldsFilter): boolean {
  return (
    filter.search.trim() !== "" || (filter.scope !== "all" && project.fieldDefinitions.length > 0)
  );
}

export function fieldsScopeOptions(): ReadonlyArray<{
  value: TakeoffFieldsScopeFilter;
  label: string;
}> {
  return [
    { value: "all", label: t("takeoffWorkspace.definitions.fields.scopeAll") },
    { value: "measurement", label: fieldScopeLabel("measurement") },
    { value: "space", label: fieldScopeLabel("space") },
  ];
}

function objectTypeLabel(kind: TakeoffDefinitionerObjectKind): string {
  return t("takeoffWorkspace.definitions.inspector.combinedType", {
    group: t(
      kind === "measured" ? "takeoffSettings.objects.measured" : "takeoffSettings.objects.counted",
    ),
    detail: t(
      kind === "measured"
        ? "takeoffSettings.objects.categoryKind"
        : "takeoffSettings.objects.countTypeKind",
    ),
  });
}

function measuredObjectRow(
  project: Project,
  category: Project["categories"][number],
): TakeoffDefinitionerObjectRow {
  const usageCount = countCategoryItems(project, category.id);
  return {
    id: category.id,
    kind: "measured",
    name: category.name,
    typeLabel: objectTypeLabel("measured"),
    unitText: `${project.settings.lengthUnit} · ${unitLabel(project.settings.areaUnit)}`,
    wasteText: t("takeoffWorkspace.definitions.inspector.wasteValue", {
      waste: formatNumber(effectiveWaste(category, project.settings.quantity), 1),
    }),
    roundingText: t("takeoffWorkspace.definitions.inspector.roundingValue", {
      rounding: formatNumber(effectiveRounding(category, project.settings.quantity), 2),
    }),
    usageCount,
    usageText: usageCount > 0 ? t("category.usage", { count: usageCount }) : t("category.unused"),
  };
}

function countedObjectRow(
  project: Project,
  type: Project["countTypes"][number],
): TakeoffDefinitionerObjectRow {
  const usageCount = countTypeItemCount(project, type.id);
  return {
    id: type.id,
    kind: "counted",
    name: countTypeLabel(project, type.id),
    typeLabel: objectTypeLabel("counted"),
    unitText: t("unit.pcs"),
    wasteText: t("takeoffWorkspace.definitions.inspector.notApplicable"),
    roundingText: t("takeoffWorkspace.definitions.inspector.wholePieces"),
    usageCount,
    usageText:
      usageCount > 0 ? t("countTypeUi.usage", { count: usageCount }) : t("countTypeUi.unused"),
  };
}

/** One object definition by stable id (category first, then count type). */
export function takeoffDefinitionerObjectRow(
  project: Project,
  objectId: string | null | undefined,
): TakeoffDefinitionerObjectRow | null {
  if (!objectId) return null;
  const category = project.categories.find((entry) => entry.id === objectId);
  if (category) return measuredObjectRow(project, category);
  const type = project.countTypes.find((entry) => entry.id === objectId);
  return type ? countedObjectRow(project, type) : null;
}

/** Object rows visible under the session-only search/kind filter. */
export function filterTakeoffDefinitionerObjects(
  project: Project,
  filter: TakeoffObjectsFilter,
): TakeoffDefinitionerObjectRow[] {
  const rows: TakeoffDefinitionerObjectRow[] = [];
  if (filter.kind !== "counted") {
    for (const category of project.categories) {
      if (objectNameMatches(category.name, filter.search)) {
        rows.push(measuredObjectRow(project, category));
      }
    }
  }
  if (filter.kind !== "measured") {
    for (const type of project.countTypes) {
      const label = countTypeLabel(project, type.id);
      if (objectNameMatches(label, filter.search)) rows.push(countedObjectRow(project, type));
    }
  }
  return rows;
}

/** Selected id when visible; otherwise the first visible row; null when empty. */
export function resolveDefinitionerSelection(
  rows: ReadonlyArray<{ id: string }>,
  selectedId: string | null | undefined,
): string | null {
  if (!rows.length) return null;
  if (selectedId && rows.some((row) => row.id === selectedId)) return selectedId;
  return rows[0]?.id ?? null;
}

export function definitionerObjectExists(
  project: Project,
  objectId: string | null | undefined,
): boolean {
  if (!objectId) return false;
  return (
    project.categories.some((entry) => entry.id === objectId) ||
    project.countTypes.some((entry) => entry.id === objectId)
  );
}

export function definitionerFieldExists(
  project: Project,
  fieldId: string | null | undefined,
): boolean {
  if (!fieldId) return false;
  return project.fieldDefinitions.some((entry) => entry.id === fieldId);
}

/** Selects one Definitioner · Objekt row by stable id, or clears it. */
export function selectTakeoffWorkspaceDefinitionsObject(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  objectId: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.definitionsObjectSelection = sanitizeSelectionId(objectId);
  return next;
}

/** Selects one Definitioner · Fält row by stable id, or clears it. */
export function selectTakeoffWorkspaceDefinitionsField(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  fieldId: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.definitionsFieldSelection = sanitizeSelectionId(fieldId);
  return next;
}

function sanitizeSelectionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id ? id : null;
}
