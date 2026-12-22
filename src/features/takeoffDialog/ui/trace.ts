import { t, type MessageKey } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import { setItemsTakeoffExcluded } from "../../../model/commands";
import type { QuantityFilters, QuantityType } from "../../../model/quantity";
import type { Project, SelectionRef } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { helpTip } from "../../helpTip";
import type { QuantityTraceResult, TraceBreakdown, TraceReason } from "../../schedules";
import { traceQuantity } from "../../schedules";
import type { QuantityTraceRequest } from "../../quantities";

/**
 * The trace region of the takeoff workspace: clicking a card, KPI or order
 * quantity selects its counted sources on the canvas (session state only —
 * never a project mutation, never an undo step) and explains the number
 * here, with the excluded groups behind it. Group actions fire only where
 * the semantics are exact: outside-takeoff rows can be shown in Markups or
 * put back through the phase-2 command (one undo, locked rows skipped by
 * the command itself), and a filtered group offers the filter reset. Every
 * other group is informational.
 */

export interface TraceCallbacks {
  /** Shows the outside-takeoff Markups preset (host closes the dialog). */
  onShowExcludedInMarkups?: () => void;
  /** Clears the quantity filters behind a filtered group (host-owned). */
  onClearFilters?: () => void;
  /** Repaints after a restore changed the project (host-owned). */
  onRestored?: () => void;
}

const REASON_KEYS: Record<TraceReason, MessageKey> = {
  hidden: "takeoffDialog.trace.reason.hidden",
  excluded: "takeoffDialog.trace.reason.excluded",
  filtered: "takeoffDialog.trace.reason.filtered",
  missingScale: "takeoffDialog.trace.reason.missingScale",
  clamped: "takeoffDialog.trace.reason.clamped",
  missingSource: "takeoffDialog.trace.reason.missingSource",
};

/** An empty live region; `showTrace` fills it. */
export function traceRegionElement(): HTMLElement {
  const region = el("div", "takeoff-trace-region");
  region.setAttribute("aria-live", "polite");
  region.hidden = true;
  return region;
}

function numberText(value: number, type?: QuantityType): string {
  return formatNumber(value, type === "count" ? 0 : 2);
}

function breakdownLine(breakdown: TraceBreakdown): string {
  const unit = breakdown.unit;
  if (breakdown.gross === undefined || breakdown.wastePct === undefined) {
    return t("takeoffDialog.trace.breakdownShort", {
      net: numberText(breakdown.net),
      order: numberText(breakdown.order),
      unit,
    });
  }
  const withWaste = breakdown.net + (breakdown.wasteQuantity ?? 0);
  return t("takeoffDialog.trace.breakdown", {
    gross: numberText(breakdown.gross),
    deduction: numberText(breakdown.deduction ?? 0),
    net: numberText(breakdown.net),
    wastePct: numberText(breakdown.wastePct),
    withWaste: numberText(withWaste),
    step: numberText(breakdown.roundingStep ?? 0),
    order: numberText(breakdown.order),
    unit,
  });
}

/**
 * Puts the trace result into `region`: selects the included sources (session
 * selection only), then renders the count, the breakdown and the excluded
 * groups with their safe actions.
 */
export function showTrace(
  region: HTMLElement,
  result: QuantityTraceResult,
  label: string,
  callbacks: TraceCallbacks = {},
): void {
  store.setSelectionMany(result.included);
  region.replaceChildren();
  region.hidden = false;

  const heading = el("h4", "takeoff-trace-title", t("takeoffDialog.trace.title"));
  heading.append(helpTip(t("takeoffDialog.trace.title"), t("takeoffDialog.help.trace")));
  heading.tabIndex = -1;
  region.append(heading);
  region.append(el("p", "takeoff-trace-context", label));

  const includedCount = result.included.length || result.includedEntityIds.length;
  region.append(
    el(
      "p",
      "takeoff-trace-included",
      includedCount > 0
        ? t("takeoffDialog.trace.included", { count: includedCount })
        : t("takeoffDialog.trace.noneIncluded"),
    ),
  );

  if (result.breakdown) {
    region.append(el("p", "takeoff-trace-breakdown", breakdownLine(result.breakdown)));
  }

  if (result.excluded.length) {
    region.append(el("h5", "takeoff-trace-not-counted", t("takeoffDialog.trace.notCounted")));
    const list = el("ul", "takeoff-trace-groups");
    for (const group of result.excluded) {
      const row = el("li", "takeoff-trace-group");
      const reason = t(REASON_KEYS[group.reason]);
      const countText =
        group.entityIds.length > 0
          ? t("takeoffDialog.trace.groupCount", { count: group.entityIds.length })
          : "";
      const text = `${reason}${countText ? `: ${countText}` : ""}`;
      row.append(el("span", "takeoff-trace-group-label", text));
      if (group.sampleNames.length) {
        row.append(el("span", "takeoff-trace-group-examples", group.sampleNames.join(", ")));
      }
      if (group.reason === "excluded" && callbacks.onShowExcludedInMarkups) {
        const show = el("button", "d-btn is-small is-ghost takeoff-trace-action");
        show.type = "button";
        show.textContent = t("takeoffDialog.trace.showInMarkups");
        show.setAttribute(
          "aria-label",
          t("takeoffDialog.trace.showInMarkupsAria", { count: group.entityIds.length }),
        );
        show.disabled = store.readOnly;
        show.addEventListener("click", () => callbacks.onShowExcludedInMarkups?.());
        row.append(show);
      }
      if (group.reason === "excluded" && group.refs.length > 0) {
        const restore = el("button", "d-btn is-small takeoff-trace-action");
        restore.type = "button";
        restore.textContent = t("takeoffDialog.trace.restore");
        restore.setAttribute(
          "aria-label",
          t("takeoffDialog.trace.restoreAria", { count: group.refs.length }),
        );
        restore.disabled = store.readOnly;
        restore.addEventListener("click", () => {
          restoreTakeoffExcluded(group.refs, callbacks.onRestored);
        });
        row.append(restore);
      }
      if (group.reason === "filtered" && callbacks.onClearFilters) {
        const clear = el("button", "d-btn is-small is-ghost takeoff-trace-action");
        clear.type = "button";
        clear.textContent = t("takeoffDialog.trace.clearFilters");
        clear.setAttribute("aria-label", t("takeoffDialog.trace.clearFiltersAria"));
        clear.addEventListener("click", () => callbacks.onClearFilters?.());
        row.append(clear);
      }
      list.append(row);
    }
    region.append(list);
  }
}

/**
 * Puts excluded items back in takeoff through the phase-2 command as one
 * undo step. Locked and hidden items are skipped by the command itself, so
 * a trace action can never mutate a locked item.
 */
export function restoreTakeoffExcluded(
  refs: readonly SelectionRef[],
  onRestored?: () => void,
): number {
  if (store.readOnly || !refs.length) return 0;
  let changed = 0;
  store.mutateIfChanged((current) => {
    changed = setItemsTakeoffExcluded(current, [...refs], false).changed;
    return changed > 0;
  }, "change");
  if (changed > 0) {
    toast(t("app.itemsIncludedInTakeoff", { count: changed }), "success");
    onRestored?.();
  }
  return changed;
}

/** Computes the trace a quantities-panel click asks for. */
export function traceForRequest(
  project: Project,
  request: QuantityTraceRequest,
  filters: QuantityFilters,
  summaryTotals: readonly {
    type: QuantityType;
    gross: number;
    deduction: number;
    net: number;
    wasteQuantity: number;
    orderQuantity: number;
    items: number;
    clamped: boolean;
    unit: string;
  }[],
): QuantityTraceResult {
  switch (request.kind) {
    case "row":
      return traceQuantity(project, { kind: "orderRow", row: request.row, filters });
    case "typeTotal":
      return traceQuantity(project, { kind: "orderTotal", total: request.total, filters });
    case "rows":
      return traceQuantity(project, { kind: "orderAll", filters });
    case "areaNet":
    case "areaOrder":
    case "lengthOrder": {
      const total =
        request.total ??
        summaryTotals.find(
          (entry) => entry.type === (request.kind === "lengthOrder" ? "length" : "area"),
        );
      if (!total) return traceQuantity(project, { kind: "orderAll", filters });
      return traceQuantity(project, { kind: "orderTotal", total, filters });
    }
  }
}
