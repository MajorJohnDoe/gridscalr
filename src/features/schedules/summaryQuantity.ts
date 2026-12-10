import { formatNumber } from "../../i18n/format";
import type { QuantityRow } from "../../model/quantity";

/**
 * Net, waste and order columns for the built-in preview, taken from the one
 * quantity engine Order uses: deductions netted per category+room, net
 * clamped at zero, waste on net, rounded up. Summed per quantity type so a
 * length and an area never merge into one meaningless number.
 */
export function quantityColumnTexts(rows: readonly QuantityRow[]): {
  netText: string;
  wasteText: string;
  orderText: string;
} {
  const byType = new Map<string, QuantityRow[]>();
  for (const row of rows) {
    const group = byType.get(row.type) ?? [];
    group.push(row);
    byType.set(row.type, group);
  }
  const decimals = (row: QuantityRow) =>
    row.type === "count" ? 0 : row.type === "angle" || row.type === "slope" ? 1 : 2;
  const parts: { net: string[]; waste: string[]; order: string[] } = {
    net: [],
    waste: [],
    order: [],
  };
  for (const group of byType.values()) {
    const unit = group[0].unit;
    const sum = (pick: (row: QuantityRow) => number) =>
      group.reduce((total, row) => total + pick(row), 0);
    parts.net.push(
      `${formatNumber(
        sum((row) => row.net),
        decimals(group[0]),
      )} ${unit}`,
    );
    parts.order.push(
      `${formatNumber(
        sum((row) => row.orderQuantity),
        decimals(group[0]),
      )} ${unit}`,
    );
    const percents = [...new Set(group.map((row) => row.wastePercent))].map((percent) =>
      formatNumber(percent, 1),
    );
    parts.waste.push(percents.map((percent) => `${percent}%`).join(" / "));
  }
  return {
    netText: parts.net.join(" · "),
    wasteText: [...new Set(parts.waste)].join(" · "),
    orderText: parts.order.join(" · "),
  };
}
