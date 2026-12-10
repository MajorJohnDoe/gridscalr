import { el } from "../../../ui/dom";
import { t, type MessageKey } from "../../../i18n";
import type { SummaryTable } from "../summary";

/**
 * The built-in live preview table: visible measurements grouped by category,
 * now with the net, waste and order columns from the shared quantity engine
 * next to length and area, so the preview shows the same order numbers as
 * the Summary section above it.
 */
export function builtInTable(table: SummaryTable): HTMLElement {
  const wrap = el("div", "schedules-table-wrap");
  const node = el("table", "schedules-table schedules-built-in");
  const caption = el("caption", "schedules-visually-hidden", t("schedules.builtInCaption"));
  const head = el("thead");
  const headRow = el("tr");
  for (const key of [
    "group",
    "count",
    "length",
    "area",
    "unit",
    "net",
    "waste",
    "order",
  ] as const) {
    const th = el("th", key === "group" || key === "unit" ? "" : "is-numeric");
    th.scope = "col";
    th.textContent = t(`schedules.table.${key}` as MessageKey);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el("tbody");
  for (const row of table.rows) {
    const tr = el("tr", "schedules-row");
    tr.append(
      el("td", "schedules-first-cell", row.label),
      el("td", "is-numeric", String(row.count)),
      el("td", "is-numeric", row.lengthText),
      el("td", "is-numeric", row.areaText),
      el("td", "", row.unit),
      el("td", "is-numeric", row.netText),
      el("td", "is-numeric", row.wasteText),
      el("td", "is-numeric", row.orderText),
    );
    body.append(tr);
  }
  const foot = el("tfoot");
  const totalRow = el("tr", "schedules-total-row");
  const label = el("th", "schedules-total-label", t("schedules.table.total"));
  label.scope = "row";
  totalRow.append(
    label,
    el("td", "is-numeric", String(table.totals.count)),
    el("td", "is-numeric", table.totals.lengthText),
    el("td", "is-numeric", table.totals.areaText),
    el("td", "", table.totals.unit),
    el("td", "is-numeric", table.totals.netText),
    el("td", "is-numeric", table.totals.wasteText),
    el("td", "is-numeric", table.totals.orderText),
  );
  foot.append(totalRow);
  node.append(caption, head, body, foot);
  wrap.append(node);
  return wrap;
}
