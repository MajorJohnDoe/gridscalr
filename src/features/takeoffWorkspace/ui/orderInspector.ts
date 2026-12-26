import { t, type MessageKey } from "../../../i18n";
import type { QuantityFilters, QuantitySummary, QuantityType } from "../../../model/quantity";
import type { Project } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { helpTip } from "../../helpTip";
import {
  buildTakeoffOrderTrace,
  type TakeoffOrderKpiTrace,
  type TakeoffOrderTrace,
} from "../model/order";
import { renderOrderEmptyClearAction, type OrderTraceActionState } from "./orderInspectorActions";
import { renderOrderTraceBody } from "./orderInspectorTrace";

/**
 * Radens underlag/trace inspector for Beställning. All data comes from the
 * shared trace/reason engine via `buildTakeoffOrderTrace`; this module renders
 * the persistent heading/title, empty states and delegates trace details and
 * resolved actions to `orderInspectorTrace`/`orderInspectorActions`.
 */

export interface OrderInspectorState extends OrderTraceActionState {
  project: Project | null | undefined;
  summary: QuantitySummary | null;
  filters: QuantityFilters | null;
  selectedRowKey: string | null;
  kpiTrace: TakeoffOrderKpiTrace | null;
}

interface FocusDescriptor {
  action: string;
  reason: string;
}

function typeLabel(type: QuantityType): string {
  return t(`quantity.type.${type}` as MessageKey);
}

function kpiTitle(trace: TakeoffOrderTrace): string {
  const kpi = trace.kpiTrace;
  if (!kpi) return t("takeoffWorkspace.order.inspector.totalScope");
  if (kpi.kind === "areaNet") return t("quantity.kpi.netArea");
  if (kpi.kind === "areaOrder") return t("quantity.kpi.orderArea");
  if (kpi.kind === "lengthOrder") return t("quantity.kpi.orderLength");
  if (kpi.kind === "rows") return t("quantity.kpi.rows");
  return `${t("quantity.totalOrder")} · ${typeLabel(kpi.type ?? "area")}`;
}

function hasExplicitOrderFilters(project: Project, filters: QuantityFilters): boolean {
  return (
    Boolean(filters.categoryId) ||
    Boolean(filters.room?.trim()) ||
    filters.includeHidden === true ||
    filters.layerIds != null ||
    (filters.page === "all" && project.pages.length > 0)
  );
}

function inspectorRegion(container: HTMLElement): HTMLElement {
  const existingOverline = container.querySelector<HTMLElement>(".tws-order-insp-overline");
  const existingRegion = container.querySelector<HTMLElement>(".takeoff-trace-region");
  if (existingOverline && existingRegion && container.children.length === 2) {
    existingOverline.textContent = t("takeoffWorkspace.tab.order");
    clear(existingRegion);
    return existingRegion;
  }
  clear(container);
  const overline = el(
    "div",
    "insp-overline tws-order-insp-overline",
    t("takeoffWorkspace.tab.order"),
  );
  const region = el("div", "takeoff-trace-region tws-order-trace-region");
  region.setAttribute("aria-live", "polite");
  region.setAttribute("aria-atomic", "false");
  region.tabIndex = -1;
  container.append(overline, region);
  return region;
}

function actionDomain(node: HTMLElement): string {
  return (
    node.closest<HTMLElement>("[data-order-reason]")?.dataset.orderReason ??
    node.dataset.orderReason ??
    ""
  );
}

function captureFocus(container: HTMLElement): FocusDescriptor | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !container.contains(active)) return null;
  const action = active.closest<HTMLElement>("[data-order-action]");
  if (!action?.dataset.orderAction) return null;
  return { action: action.dataset.orderAction, reason: actionDomain(action) };
}

function restoreFocus(
  container: HTMLElement,
  region: HTMLElement,
  descriptor: FocusDescriptor | null,
): void {
  if (!descriptor) return;
  const match = [...container.querySelectorAll<HTMLElement>("[data-order-action]")].find(
    (node) =>
      node.dataset.orderAction === descriptor.action &&
      actionDomain(node) === descriptor.reason &&
      !(node instanceof HTMLButtonElement && node.disabled),
  );
  (match ?? region).focus({ preventScroll: true });
}

export function renderOrderInspector(container: HTMLElement, state: OrderInspectorState): void {
  const descriptor = captureFocus(container);
  const region = inspectorRegion(container);

  const project = state.project;
  const summary = state.summary;
  const filters = state.filters;
  const trace =
    project && summary && filters
      ? buildTakeoffOrderTrace({
          project,
          summary,
          filters,
          selectedRowKey: state.selectedRowKey,
          kpiTrace: state.kpiTrace,
        })
      : null;

  if (!project || !summary || !filters || !trace) {
    const messageKey: MessageKey =
      !project || !summary || !filters
        ? "takeoffWorkspace.order.inspector.emptyNoRow"
        : summary.rows.length === 0
          ? hasExplicitOrderFilters(project, filters)
            ? "takeoffWorkspace.order.inspector.emptyFiltered"
            : "takeoffWorkspace.order.inspector.emptyNoRows"
          : "takeoffWorkspace.order.inspector.emptyNoRow";
    region.append(el("p", "insp-empty tws-order-insp-empty", t(messageKey)));
    if (messageKey === "takeoffWorkspace.order.inspector.emptyFiltered") {
      renderOrderEmptyClearAction(region, state);
    }
    restoreFocus(container, region, descriptor);
    return;
  }

  const heading = el("h3", "takeoff-trace-title", t("takeoffWorkspace.help.rowTrace"));
  heading.append(helpTip(t("takeoffWorkspace.help.rowTrace"), t("takeoffDialog.help.trace")));
  region.append(heading);

  const titleRow = el("div", "insp-title-row tws-order-title-row");
  const row = trace.row;
  const titleText = row
    ? `${row.categoryName} · ${row.room || t("quantity.noRoom")}`
    : kpiTitle(trace);
  const pillText = row
    ? row.countTypeLabel
      ? `${typeLabel(row.type)} · ${row.countTypeLabel}`
      : typeLabel(row.type)
    : t("takeoffWorkspace.order.inspector.totalScope");
  titleRow.append(el("h4", "", titleText), el("span", "d-pill tws-order-title-pill", pillText));
  region.append(titleRow);
  renderOrderTraceBody(region, project, trace, state);
  restoreFocus(container, region, descriptor);
}
