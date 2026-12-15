import { t, type MessageKey } from "../../i18n";
import { helpTip } from "../helpTip";
import type { QuantitySummary, QuantityType, QuantityTypeTotal } from "../../model/quantity";
import { formatNumber } from "../../model/units";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import type { QuantityTraceRequest } from "./model";

/**
 * Presentation of one quantity summary for the Order dialog: the headline
 * totals first, then the aligned table with a totals row. The arithmetic
 * stays in `src/model/quantity`; this module only formats its result.
 */

function formatValue(value: number, type: QuantityType): string {
  return formatNumber(value, type === "count" ? 0 : type === "angle" || type === "slope" ? 1 : 2);
}

function typeLabel(type: QuantityType): string {
  if (type === "length") return t("quantity.type.length");
  if (type === "area") return t("quantity.type.area");
  if (type === "angle") return t("quantity.type.angle");
  if (type === "slope") return t("quantity.type.slope");
  if (type === "volume") return t("quantity.type.volume");
  return t("quantity.type.count");
}

function totalFor(summary: QuantitySummary, type: QuantityType): QuantityTypeTotal | undefined {
  return summary.totals.find((total) => total.type === type);
}

function kpi(
  label: string,
  value: string,
  unit = "",
  accent = false,
  onTrace?: () => void,
): HTMLElement {
  const card = el("div", `quantity-kpi${accent ? " is-accent" : ""}`);
  const valueEl = el("div", "quantity-kpi-value");
  valueEl.append(el("span", "", value));
  // Only the trace button needs a spaced textContent (its accessible name
  // is built from it); the plain KPI keeps its compact value+unit text.
  if (unit) {
    if (onTrace) valueEl.append(document.createTextNode(" "));
    valueEl.append(el("span", "quantity-kpi-unit", unit));
  }
  card.append(el("span", "quantity-kpi-label", label), valueEl);
  if (onTrace) {
    // The whole KPI becomes the trace button; its accessible name carries
    // label, value and unit so the action is understandable without sight.
    const button = el("button", "btn quantity-kpi-trace") as HTMLButtonElement;
    button.type = "button";
    button.setAttribute(
      "aria-label",
      t("quantity.traceKpiAria", { label, value: unit ? `${value} ${unit}` : value }),
    );
    button.append(el("span", "quantity-kpi-label", label), document.createTextNode(" "), valueEl);
    button.addEventListener("click", onTrace);
    card.replaceChildren(button);
  }
  return card;
}

/**
 * Net area, order area, row count and order length — readable without
 * scrolling. With `onTrace` every KPI is a button naming its sources.
 */
export function renderQuantityKpis(
  summary: QuantitySummary,
  onTrace?: (request: QuantityTraceRequest) => void,
): HTMLElement {
  const area = totalFor(summary, "area");
  const length = totalFor(summary, "length");
  const wrap = el("div", "quantity-kpis");
  wrap.append(
    kpi(
      t("quantity.kpi.netArea"),
      area ? formatValue(area.net, "area") : "0",
      area?.unit ?? "",
      false,
      onTrace ? () => onTrace({ kind: "areaNet", total: area }) : undefined,
    ),
    kpi(
      t("quantity.kpi.orderArea"),
      area ? formatValue(area.orderQuantity, "area") : "0",
      area?.unit ?? "",
      true,
      onTrace ? () => onTrace({ kind: "areaOrder", total: area }) : undefined,
    ),
    kpi(
      t("quantity.kpi.rows"),
      formatNumber(summary.rows.length, 0),
      "",
      false,
      onTrace ? () => onTrace({ kind: "rows" }) : undefined,
    ),
    kpi(
      t("quantity.kpi.orderLength"),
      length ? formatValue(length.orderQuantity, "length") : "0",
      length?.unit ?? "",
      true,
      onTrace ? () => onTrace({ kind: "lengthOrder", total: length }) : undefined,
    ),
  );
  return wrap;
}

function headerRow(): HTMLElement {
  const head = el("tr");
  // The order arithmetic columns carry one (?) each (#568); the plain nouns
  // (category, type, net, items) stay unadorned.
  const columns: { label: string; help?: MessageKey }[] = [
    { label: t("quantity.table.categoryRoom") },
    { label: t("quantity.table.type") },
    { label: t("quantity.gross"), help: "takeoffDialog.help.gross" },
    { label: t("quantity.deduct"), help: "takeoffDialog.help.deduct" },
    { label: t("quantity.net") },
    { label: t("quantity.waste"), help: "takeoffDialog.help.wasteColumn" },
    { label: t("quantity.order"), help: "takeoffDialog.help.orderColumn" },
    { label: t("quantity.table.items") },
  ];
  for (const column of columns) {
    const th = el("th", "", column.label);
    if (column.help) th.append(helpTip(column.label, t(column.help)));
    head.append(th);
  }
  return head;
}

function numericCell(value: string, className = ""): HTMLElement {
  return el("td", className || undefined, value);
}

/**
 * One aligned row per category/room/type, with a totals row per type. With
 * `onTrace` each row's order quantity is a button tracing that row.
 */
export function renderQuantityTable(
  summary: QuantitySummary,
  onTrace?: (request: QuantityTraceRequest) => void,
): HTMLElement {
  if (!summary.rows.length) {
    const empty = el("div", "empty-note quantity-empty");
    empty.setAttribute("role", "status");
    empty.innerHTML = `${icon("quantities", 24)}<div>${t("quantity.empty")}</div>`;
    return empty;
  }

  const table = el("table", "quantity-table");
  const thead = el("thead");
  thead.append(headerRow());
  table.append(thead);

  const body = el("tbody");
  for (const row of summary.rows) {
    const tr = el("tr");
    tr.classList.toggle("is-clamped", row.clamped);
    const category = el("td", "quantity-table-category");
    category.append(
      el("span", "quantity-table-name", row.categoryName),
      el("span", "quantity-table-room", row.room || t("quantity.noRoom")),
    );
    if (row.clamped) {
      const warning = el("span", "quantity-table-warning");
      warning.innerHTML = `${icon("warning", 12)}<span>${t("quantity.clamped")}</span>`;
      category.append(warning);
    }
    const type = el("td");
    type.append(
      el(
        "span",
        "",
        row.countTypeLabel ? `${typeLabel(row.type)} · ${row.countTypeLabel}` : typeLabel(row.type),
      ),
    );
    const order = numericCell(
      `${formatValue(row.orderQuantity, row.type)} ${row.unit}`,
      "quantity-table-order",
    );
    if (onTrace) {
      const traceButton = el(
        "button",
        "btn btn-small btn-ghost quantity-order-trace",
      ) as HTMLButtonElement;
      traceButton.type = "button";
      traceButton.textContent = order.textContent ?? "";
      traceButton.setAttribute(
        "aria-label",
        t("quantity.traceRowAria", {
          category: row.categoryName,
          type: row.countTypeLabel ?? typeLabel(row.type),
          value: `${formatValue(row.orderQuantity, row.type)} ${row.unit}`,
        }),
      );
      traceButton.addEventListener("click", () => onTrace({ kind: "row", row }));
      order.replaceChildren(traceButton);
    }
    order.title =
      row.roundingStep > 0
        ? t("quantity.roundedUp", { step: formatNumber(row.roundingStep, 2), unit: row.unit })
        : t("quantity.noRounding");
    const waste = numericCell(`${formatValue(row.wasteQuantity, row.type)} ${row.unit}`);
    waste.title = t("quantity.wasteTitle", { percent: formatNumber(row.wastePercent, 2) });
    tr.append(
      category,
      type,
      numericCell(formatValue(row.gross, row.type)),
      numericCell(formatValue(row.deduction, row.type), "is-deduction"),
      numericCell(formatValue(row.net, row.type), "is-net"),
      waste,
      order,
      numericCell(formatNumber(row.items, 0)),
    );
    body.append(tr);
  }
  table.append(body);

  const foot = el("tfoot");
  for (const total of summary.totals) {
    const tr = el("tr", "quantity-table-total");
    tr.classList.toggle("is-clamped", total.clamped);
    const label = el("td");
    label.append(el("span", "", `${t("quantity.totalOrder")} · ${typeLabel(total.type)}`));
    const totalOrder = numericCell(
      `${formatValue(total.orderQuantity, total.type)} ${total.unit}`,
      "quantity-table-order",
    );
    if (onTrace) {
      const traceButton = el(
        "button",
        "btn btn-small btn-ghost quantity-order-trace",
      ) as HTMLButtonElement;
      traceButton.type = "button";
      traceButton.textContent = totalOrder.textContent ?? "";
      traceButton.setAttribute(
        "aria-label",
        t("quantity.traceRowAria", {
          category: t("quantity.totalOrder"),
          type: typeLabel(total.type),
          value: `${formatValue(total.orderQuantity, total.type)} ${total.unit}`,
        }),
      );
      traceButton.addEventListener("click", () => onTrace({ kind: "typeTotal", total }));
      totalOrder.replaceChildren(traceButton);
    }
    tr.append(
      label,
      el("td"),
      numericCell(formatValue(total.gross, total.type)),
      numericCell(formatValue(total.deduction, total.type)),
      numericCell(formatValue(total.net, total.type)),
      numericCell(`${formatValue(total.wasteQuantity, total.type)} ${total.unit}`),
      totalOrder,
      numericCell(formatNumber(total.items, 0)),
    );
    foot.append(tr);
  }
  table.append(foot);
  return table;
}
