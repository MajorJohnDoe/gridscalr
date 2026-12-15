import type {
  Category,
  CountTypeDef,
  FieldAppliesTo,
  FieldDefinition,
  FieldSet,
  ScheduleDefinition,
} from "../../../model/types";

/**
 * Content shapes used only for apply-plan equality. Each shape drops the
 * definition's own id (identity is matched separately) and, for fields, the
 * display order, which the project keeps when a field is reused.
 */

export function labelEquals(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function categoryContent(category: Category) {
  return {
    name: category.name,
    wastePercent: category.wastePercent,
    roundingStep: category.roundingStep,
    summaryRole: category.summaryRole,
  };
}

export function countTypeContent(countType: CountTypeDef) {
  return {
    label: countType.label,
    glyph: countType.glyph,
    summaryRole: countType.summaryRole,
  };
}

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

export function scheduleContent(schedule: ScheduleDefinition) {
  return {
    name: schedule.name,
    source: schedule.source,
    rowMode: schedule.rowMode,
    columns: schedule.columns.map((column) => ({
      field: column.field,
      label: column.label,
      width: column.width,
      visible: column.visible,
      format: column.format,
    })),
    filters: schedule.filters,
    groupBy: schedule.groupBy,
    sort: schedule.sort,
    totals: schedule.totals,
  };
}
