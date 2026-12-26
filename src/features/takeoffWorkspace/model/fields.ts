import { t, type MessageKey } from "../../../i18n";
import { fieldAppliesToLabels } from "../../../model/fields";
import type { FieldDefinition, FieldScope, Project } from "../../../model/types";
import { fieldSetFields, fieldSetsForScope, fieldValueCount, fieldsForScope } from "../../fields";
import type { TakeoffFieldsFilter, TakeoffFieldsScopeFilter } from "./sessionFields";

/**
 * Pure row, filter and field-set projections for Definitioner · Fält. Every
 * value is derived from the live project and existing field rules; nothing
 * here mutates or persists data.
 */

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
