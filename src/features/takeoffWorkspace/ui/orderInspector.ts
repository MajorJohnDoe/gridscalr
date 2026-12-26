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
import { renderOrderTraceBody } from "./orderInspectorTrace";

/**
 * Radens underlag/trace inspector for Beställning. All data comes from the
 * shared trace/reason engine via `buildTakeoffOrderTrace`; this module renders
 * the heading, title, empty states and delegates trace details to
 * `orderInspectorTrace`. Display only: no actions or mutations here.
 */

export interface OrderInspectorState {
  project: Project | null | undefined;
  summary: QuantitySummary | null;
  filters: QuantityFilters | null;
  selectedRowKey: string | null;
  kpiTrace: TakeoffOrderKpiTrace | null;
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

export function renderOrderInspector(container: HTMLElement, state: OrderInspectorState): void {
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
  renderOrderTraceBody(region, trace);
}
