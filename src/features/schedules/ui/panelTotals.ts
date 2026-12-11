import { formatNumber } from "../../../i18n/format";
import { t } from "../../../i18n";
import type { ScheduleRow, ScheduleTotalValue } from "../model";

/**
 * Presentation-only per-unit totals for the right-dock Takeoff tab (#504).
 *
 * The schedule engine still computes one total per definition entry, with its
 * `mixedUnits` flag. This module never changes that maths for CSV, the placed
 * table or the builder preview: it only decides how the dock footer and group
 * headers read those values. A total whose contributing rows mix units is
 * recomputed per unit group from the same rows and operation, so a mixed sum
 * is never shown in the tab; a single-unit total keeps its value and gains
 * the unit beside it.
 */

export interface PanelTotalRow {
  /** Footer label for a split row, or null for the plain "Total" label. */
  label: string | null;
  totals: ScheduleTotalValue[];
}

function unitOf(row: ScheduleRow): string {
  return row.values.unit?.text?.trim() ?? "";
}

/** Distinct units among rows carrying a numeric value for the total field. */
function contributingUnits(rows: readonly ScheduleRow[], total: ScheduleTotalValue): string[] {
  const units: string[] = [];
  for (const row of rows) {
    const cell = row.values[total.field];
    if (!cell || cell.value === null || !Number.isFinite(cell.value)) continue;
    const unit = unitOf(row);
    if (unit && !units.includes(unit)) units.push(unit);
  }
  return units;
}

function withUnit(total: ScheduleTotalValue, unit: string): string {
  return unit ? `${total.text} ${unit}` : total.text;
}

/** One per-unit variant of a mixed total, recomputed over that unit's rows. */
function perUnitVariant(
  rows: readonly ScheduleRow[],
  total: ScheduleTotalValue,
  unit: string,
): ScheduleTotalValue {
  const group = rows.filter((row) => unitOf(row) === unit);
  const values: number[] = [];
  for (const row of group) {
    const cell = row.values[total.field];
    if (cell && cell.value !== null && Number.isFinite(cell.value)) values.push(cell.value);
  }
  if (!values.length) return { ...total, text: "–", value: null, mixedUnits: false };
  let result: number;
  switch (total.op) {
    case "count":
      result = group.length;
      break;
    case "avg":
      result = values.reduce((sum, value) => sum + value, 0) / values.length;
      break;
    case "min":
      result = Math.min(...values);
      break;
    case "max":
      result = Math.max(...values);
      break;
    case "sum":
      result = values.reduce((sum, value) => sum + value, 0);
      break;
  }
  return {
    ...total,
    text: withUnit({ ...total, text: formatNumber(result, 3) }, unit),
    value: result,
    mixedUnits: false,
  };
}

/**
 * Expand every total for display: a mixed total becomes one variant per unit
 * (in first-seen unit order), a single-unit total gains its unit, and a count
 * or invalid total is shown as computed.
 */
export function expandedDisplayTotals(
  rows: readonly ScheduleRow[],
  totals: readonly ScheduleTotalValue[],
): ScheduleTotalValue[] {
  const out: ScheduleTotalValue[] = [];
  for (const total of totals) {
    if (total.invalid || total.value === null || total.op === "count") {
      out.push(total.mixedUnits ? perUnitVariant(rows, total, "") : total);
      continue;
    }
    if (total.mixedUnits) {
      const units: string[] = [];
      for (const row of rows) {
        const unit = unitOf(row);
        if (!units.includes(unit)) units.push(unit);
      }
      for (const unit of units) out.push(perUnitVariant(rows, total, unit));
      continue;
    }
    const units = contributingUnits(rows, total);
    out.push(units.length === 1 ? { ...total, text: withUnit(total, units[0]) } : total);
  }
  return out;
}

/**
 * Footer rows for the dock table: the plain totals in one row, then one row
 * per unit for each mixed total. `mixed` is true when any total mixes units,
 * which is when the panel shows its warning above the table.
 */
export function panelTotalRows(
  rows: readonly ScheduleRow[],
  totals: readonly ScheduleTotalValue[],
): { mixed: boolean; rows: PanelTotalRow[] } {
  const mixed = totals.some((total) => total.mixedUnits);
  const out: PanelTotalRow[] = [];
  const plain = totals.filter((total) => !total.mixedUnits);
  if (plain.length) out.push({ label: null, totals: expandedDisplayTotals(rows, plain) });
  for (const total of totals.filter((candidate) => candidate.mixedUnits)) {
    const units: string[] = [];
    for (const row of rows) {
      const unit = unitOf(row);
      if (!units.includes(unit)) units.push(unit);
    }
    for (const unit of units) {
      out.push({
        label: unit ? t("schedules.table.totalByUnit", { unit }) : null,
        totals: [perUnitVariant(rows, total, unit)],
      });
    }
  }
  return { mixed, rows: out };
}
