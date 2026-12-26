import { t, type MessageKey } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { QuantityType } from "../../../model/quantity";
import type { Project } from "../../../model/types";
import { el } from "../../../ui/dom";
import type { TraceReason } from "../../schedules";
import type { TakeoffOrderTrace } from "../model/order";
import {
  appendOrderExcludedActions,
  renderOrderTraceActions,
  type OrderTraceActionState,
} from "./orderInspectorActions";

/**
 * Trace details of the Beställning inspector: breakdown rows, included count
 * and excluded reason groups. All values come from the model trace; this
 * module formats and displays them and delegates action controls to
 * `orderInspectorActions`.
 */

const TRACE_REASON_KEYS: Record<TraceReason, MessageKey> = {
  hidden: "takeoffDialog.trace.reason.hidden",
  excluded: "takeoffDialog.trace.reason.excluded",
  filtered: "takeoffDialog.trace.reason.filtered",
  missingScale: "takeoffDialog.trace.reason.missingScale",
  clamped: "takeoffDialog.trace.reason.clamped",
  missingSource: "takeoffDialog.trace.reason.missingSource",
};

function typeDigits(type: QuantityType | null): number {
  if (type === "count") return 0;
  if (type === "angle" || type === "slope") return 1;
  return 2;
}

function formatQty(value: number, type: QuantityType | null, unit: string): string {
  const text = formatNumber(value, typeDigits(type));
  return unit ? `${text} ${unit}` : text;
}

function appendKv(list: HTMLElement, label: string, value: string, total = false): void {
  list.append(
    el("dt", total ? "total-label" : "", label),
    el("dd", total ? "total-value" : "", value),
  );
}

function appendBreakdown(region: HTMLElement, trace: TakeoffOrderTrace): void {
  const breakdown = trace.trace.breakdown;
  if (!breakdown) return;
  const unit = breakdown.unit || trace.unit;
  const card = el("div", "insp-card tws-order-summary");
  const head = el("div", "tws-order-order-head");
  head.append(
    el("span", "tws-order-order-value", formatQty(breakdown.order, trace.type, unit)),
    el("span", "tws-order-order-label", t("takeoffWorkspace.order.inspector.orderTitle")),
  );
  card.append(head);
  const list = el("dl", "kv breakdown takeoff-trace-breakdown tws-order-breakdown");
  if (breakdown.gross !== undefined) {
    appendKv(list, t("quantity.gross"), formatQty(breakdown.gross, trace.type, unit));
  }
  if (breakdown.deduction !== undefined) {
    appendKv(list, t("quantity.deduct"), formatQty(breakdown.deduction, trace.type, unit));
  }
  appendKv(list, t("quantity.net"), formatQty(breakdown.net, trace.type, unit));
  appendKv(
    list,
    t("takeoffWorkspace.order.inspector.wastePercent"),
    `${formatNumber(breakdown.wastePct ?? 0, 2)} %`,
  );
  appendKv(
    list,
    t("takeoffWorkspace.order.inspector.wasteAmount"),
    formatQty(breakdown.wasteQuantity ?? 0, trace.type, unit),
  );
  appendKv(
    list,
    t("takeoffWorkspace.order.inspector.roundingStep"),
    breakdown.roundingStep && breakdown.roundingStep > 0
      ? formatQty(breakdown.roundingStep, trace.type, unit)
      : t("quantity.noRounding"),
  );
  appendKv(
    list,
    t("takeoffWorkspace.order.inspector.orderTitle"),
    formatQty(breakdown.order, trace.type, unit),
    true,
  );
  if (trace.scope === "row" && trace.row) {
    appendKv(list, t("quantity.table.items"), formatNumber(trace.row.items, 0));
  }
  card.append(list);
  region.append(card);
}

function appendExcluded(
  region: HTMLElement,
  trace: TakeoffOrderTrace,
  state: OrderTraceActionState,
): void {
  const groups = trace.trace.excluded;
  region.append(el("h5", "takeoff-trace-not-counted", t("takeoffDialog.trace.notCounted")));
  if (!groups.length) {
    region.append(
      el("p", "tws-order-trace-none", t("takeoffWorkspace.order.inspector.excludedNone")),
    );
    return;
  }
  const list = el("ul", "takeoff-trace-groups tws-order-trace-groups");
  for (const group of groups) {
    const item = el("li", "takeoff-trace-group tws-order-trace-group");
    item.dataset.orderReason = group.reason;
    item.append(
      el(
        "span",
        "takeoff-trace-group-label tws-order-group-label",
        t(TRACE_REASON_KEYS[group.reason]),
      ),
    );
    const count = group.entityIds.length || group.refs.length;
    if (count > 0) {
      item.append(
        el("span", "tws-order-group-count", t("takeoffDialog.trace.groupCount", { count })),
      );
    }
    if (group.sampleNames.length) {
      item.append(
        el(
          "span",
          "takeoff-trace-group-examples tws-order-group-samples",
          t("takeoffWorkspace.inspector.excluded.samples", {
            names: group.sampleNames.join(", "),
          }),
        ),
      );
    }
    appendOrderExcludedActions(item, group, state);
    list.append(item);
  }
  region.append(list);
}

export function renderOrderTraceBody(
  region: HTMLElement,
  project: Project,
  trace: TakeoffOrderTrace,
  state: OrderTraceActionState = {},
): void {
  appendBreakdown(region, trace);
  const included = el("div", "takeoff-trace-included tws-order-included");
  included.append(
    el(
      "p",
      "tws-order-included-count",
      trace.includedCount > 0
        ? t("takeoffWorkspace.order.inspector.includedCount", { count: trace.includedCount })
        : t("takeoffWorkspace.order.inspector.includedNone"),
    ),
  );
  region.append(included);
  appendExcluded(region, trace, state);
  renderOrderTraceActions(region, project, trace, state);
  region.append(
    el(
      "p",
      "insp-footnote tws-order-source-note",
      t("takeoffWorkspace.order.inspector.sourceNote"),
    ),
  );
}
