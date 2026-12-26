import type { ResolvedScheduleView } from "../../schedules";

/**
 * Effective rendered-column rules for Mängdscheman: Category is omitted while
 * grouping by category and another visible column remains, so the table always
 * keeps at least one rendered column.
 */

export function shouldOmitCategoryColumn(resolved: ResolvedScheduleView): boolean {
  return (
    resolved.effectiveGroupBy === "category" &&
    resolved.columns.some(
      (column) => column.field !== "category" && !resolved.hiddenColumnIds.includes(column.id),
    )
  );
}

export function renderedScheduleColumnIds(
  resolved: ResolvedScheduleView,
  hiddenColumnIds: readonly string[] = resolved.hiddenColumnIds,
): string[] {
  const visible = resolved.columns.filter((column) => !hiddenColumnIds.includes(column.id));
  const omitCategory =
    resolved.effectiveGroupBy === "category" &&
    visible.some((column) => column.field !== "category");
  return (omitCategory ? visible.filter((column) => column.field !== "category") : visible).map(
    (column) => column.id,
  );
}
