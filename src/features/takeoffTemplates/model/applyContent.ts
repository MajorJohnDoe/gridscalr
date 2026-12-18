import type { Category, CountTypeDef, ScheduleDefinition } from "../../../model/types";

export { labelEquals } from "../../../model/fieldApplyContent";

/**
 * Content shapes used only for apply-plan equality. Each shape drops the
 * definition's own id (identity is matched separately) and, for fields, the
 * display order, which the project keeps when a field is reused. Field and
 * field-set content shapes are shared with the field-set tool plan in
 * `src/model/fieldApplyContent.ts`.
 */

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
