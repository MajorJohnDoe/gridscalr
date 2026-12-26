import { t, type MessageKey } from "../../../i18n";
import { currentPageId } from "../../../model/pages";
import type { QuantityFilters, QuantityRow, QuantitySummary } from "../../../model/quantity";
import type { PageId, SelectionRef } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  mountQuantities,
  quantityFiltersFor,
  quantityPanelState,
  refreshQuantitiesPanel,
  unmountQuantities,
  type QuantityTraceRequest,
} from "../../quantities";
import {
  quantityRowKey,
  revalidateTakeoffOrderKpiTrace,
  takeoffOrderKpiTraceFromRequest,
  type TakeoffOrderKpiTrace,
  type TakeoffOrderObjectAction,
  type TakeoffOrderSelectionState,
  type TakeoffQuantityExportKind,
} from "../model/order";
import { takeoffWorkspaceProjectIdentity } from "../model/session";
import { renderOrderInspector } from "./orderInspector";

/**
 * Beställning host of the takeoff workspace. The left rail mounts the existing
 * production quantity filters into the shared quantities panel state and
 * engine; the center mounts its live KPIs, notices and selectable summary table;
 * the right inspector renders the selected row / KPI trace from the shared
 * trace engine. All selection and trace state is session-only.
 */

interface OrderExportAction {
  kind: TakeoffQuantityExportKind;
  labelKey: MessageKey;
  icon: string;
  idSuffix: string;
}

const ORDER_EXPORTS: readonly OrderExportAction[] = [
  {
    kind: "quantity-csv",
    labelKey: "takeoffWorkspace.order.exportCsv",
    icon: "download",
    idSuffix: "csv",
  },
  {
    kind: "quantity-xlsx",
    labelKey: "takeoffWorkspace.order.exportExcel",
    icon: "schedule",
    idSuffix: "xlsx",
  },
  {
    kind: "quantity-pdf",
    labelKey: "takeoffWorkspace.order.exportPdf",
    icon: "file",
    idSuffix: "pdf",
  },
];

export interface OrderViewOptions {
  /** Forwards one quantity report export kind to the existing host exportAs. */
  exportQuantity?: (kind: TakeoffQuantityExportKind) => void;
  /** Shows the outside-takeoff Markups preset; the controller closes first. */
  onShowTakeoffExcluded?: () => void;
  /** Workspace view-only note id for disabled inspector controls. */
  reasonId?: string;
  /** Reports session-only row selection and KPI trace focus to the host. */
  onSelectionChange?: (selection: TakeoffOrderSelectionState) => void;
  onRestoreExcluded?: (refs: readonly SelectionRef[]) => void;
  onClearFilters?: () => void;
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  openProperties?: (pageId: PageId, layerId: string, itemId: string) => void;
  onEditObject?: (action: TakeoffOrderObjectAction) => void;
}

export interface OrderViewRenderState {
  active: boolean;
  readOnly?: boolean;
  selectedRowKey?: string | null;
  kpiTrace?: TakeoffOrderKpiTrace | null;
}

export interface OrderView {
  panel: HTMLElement;
  headActions: HTMLElement;
  render: (state: OrderViewRenderState) => void;
  deactivate: () => void;
  dispose: () => void;
}

function sameKpiTrace(
  left: TakeoffOrderKpiTrace | null | undefined,
  right: TakeoffOrderKpiTrace | null | undefined,
): boolean {
  return (
    (left?.kind ?? null) === (right?.kind ?? null) && (left?.type ?? null) === (right?.type ?? null)
  );
}

export function createOrderView(options: OrderViewOptions = {}): OrderView {
  const panel = el("section", "tws-view tws-view-order") as HTMLElement;
  panel.id = "tws-view-order";
  panel.dataset.twsView = "order";
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "tws-tab-order");
  panel.tabIndex = 0;
  panel.hidden = true;

  const label = t("takeoffWorkspace.tab.order");
  const rail = el("aside", "tws-rail tws-order-rail") as HTMLElement;
  rail.setAttribute("aria-label", t("takeoffWorkspace.order.filtersAria"));
  rail.dataset.twsMount = "order-rail";
  const railPad = el("div", "rail-pad tws-order-rail-pad");
  const railTitleRow = el("div", "rail-title-row");
  const railTitle = el("h2", "", t("takeoffWorkspace.order.filtersTitle"));
  railTitleRow.append(railTitle);
  const filterHost = el("div", "tws-order-rail-filters");
  filterHost.dataset.twsMount = "order-rail-filters";
  railPad.append(
    railTitleRow,
    filterHost,
    el("div", "rail-spacer"),
    el("p", "rail-note", t("takeoffWorkspace.order.railNote")),
  );
  rail.append(railPad);

  const center = el("div", "tws-center tws-order-center");
  center.dataset.twsMount = "order-center";
  const viewbar = el("div", "tws-viewbar tws-order-viewbar");
  const heading = el("h2", "tws-viewbar-title", label);
  heading.id = "tws-heading-order";
  heading.dataset.twsViewHeading = "order";
  heading.tabIndex = -1;
  viewbar.append(heading);
  const host = el("div", "tws-order-host");
  center.append(viewbar, host);

  const inspector = el("aside", "tws-inspector tws-order-inspector");
  inspector.setAttribute("aria-label", t("takeoffWorkspace.inspectorAria", { view: label }));
  inspector.dataset.twsMount = "order-inspector";

  panel.append(rail, center, inspector);

  const headActions = el("div", "tws-order-actions");
  headActions.hidden = true;
  for (const entry of ORDER_EXPORTS) {
    const exportButton = el(
      "button",
      "d-btn is-small tws-head-action tws-order-export",
    ) as HTMLButtonElement;
    exportButton.type = "button";
    exportButton.id = `tws-order-export-${entry.idSuffix}`;
    exportButton.dataset.twsAction = entry.kind;
    const iconHost = el("span", "tws-head-action-icon");
    iconHost.innerHTML = icon(entry.icon, 13);
    exportButton.append(iconHost, el("span", "", t(entry.labelKey)));
    exportButton.addEventListener("click", () => options.exportQuantity?.(entry.kind));
    headActions.append(exportButton);
  }

  let mounted = false;
  let disposed = false;
  let renderedRevision: number | null = null;
  let renderedPage: number | null = null;
  let renderedIdentity = "";
  let selectedRowKey: string | null = null;
  let kpiTrace: TakeoffOrderKpiTrace | null = null;
  let readOnly = false;
  let lastSummary: QuantitySummary | null = null;
  let lastFilters: QuantityFilters | null = null;

  const notifySelection = (): void => {
    options.onSelectionChange?.({ selectedRowKey, kpiTrace });
  };

  const resolveSelection = (rows: readonly QuantityRow[]): string | null => {
    let next = selectedRowKey;
    if (next && !rows.some((row) => quantityRowKey(row) === next)) next = null;
    if (next !== selectedRowKey) {
      selectedRowKey = next;
      notifySelection();
    }
    return selectedRowKey;
  };

  const renderInspector = (): void => {
    const project = store.project;
    renderOrderInspector(inspector, {
      project,
      summary: lastSummary,
      filters:
        lastFilters ??
        (project
          ? quantityFiltersFor(currentPageId(project, store.ui.page), quantityPanelState)
          : null),
      selectedRowKey,
      kpiTrace,
      readOnly,
      ...(options.reasonId ? { reasonId: options.reasonId } : {}),
      ...(options.onShowTakeoffExcluded
        ? { onShowTakeoffExcluded: options.onShowTakeoffExcluded }
        : {}),
      ...(options.onClearFilters ? { onClearFilters: options.onClearFilters } : {}),
      ...(options.onRestoreExcluded ? { onRestoreExcluded: options.onRestoreExcluded } : {}),
      ...(options.navigateToItem
        ? {
            onReveal: (target) =>
              options.navigateToItem?.(target.pageId, target.layerId, target.itemId),
          }
        : {}),
      ...(options.openProperties
        ? {
            onOpenProperties: (target) =>
              options.openProperties?.(target.pageId, target.layerId, target.itemId),
          }
        : {}),
      ...(options.onEditObject ? { onEditObject: options.onEditObject } : {}),
    });
  };

  const syncSummary = (summary: QuantitySummary, filters: QuantityFilters): void => {
    lastSummary = summary;
    lastFilters = filters;
    if (kpiTrace) {
      const next = revalidateTakeoffOrderKpiTrace(summary, kpiTrace);
      if (!sameKpiTrace(next, kpiTrace)) {
        kpiTrace = next;
        notifySelection();
      }
    }
    renderInspector();
  };

  const selectRow = (rowKey: string): void => {
    selectedRowKey = rowKey;
    kpiTrace = null;
    notifySelection();
    renderInspector();
  };

  const handleTraceRequest = (request: QuantityTraceRequest): void => {
    if (request.kind === "row") {
      selectRow(quantityRowKey(request.row));
      return;
    }
    const nextRaw = takeoffOrderKpiTraceFromRequest(request);
    if (!nextRaw) return;
    kpiTrace = lastSummary ? revalidateTakeoffOrderKpiTrace(lastSummary, nextRaw) : nextRaw;
    notifySelection();
    renderInspector();
  };

  const mount = (): void => {
    if (!store.project) return;
    lastSummary = null;
    lastFilters = null;
    mountQuantities(host, {
      rail: filterHost,
      ...(options.onShowTakeoffExcluded
        ? { onShowTakeoffExcluded: options.onShowTakeoffExcluded }
        : {}),
      onTraceQuantity: (request) => handleTraceRequest(request),
      onSummaryRendered: (summary, filters) => syncSummary(summary, filters),
      rowSelection: {
        selectedKey: () => selectedRowKey,
        resolve: (rows) => resolveSelection(rows),
        onSelect: (_row, key) => selectRow(key),
      },
    });
    mounted = true;
    renderedRevision = store.revision;
    renderedPage = store.ui.page;
    renderedIdentity = takeoffWorkspaceProjectIdentity(store.project);
  };

  const unmount = (): void => {
    if (!mounted) {
      clear(host);
      clear(inspector);
      return;
    }
    mounted = false;
    renderedRevision = null;
    renderedPage = null;
    renderedIdentity = "";
    lastSummary = null;
    lastFilters = null;
    unmountQuantities();
    clear(host);
    clear(inspector);
  };

  return {
    panel,
    headActions,
    render: (state) => {
      if (disposed) return;
      if (!state.active || !store.project) {
        unmount();
        return;
      }
      let selectionTouched = false;
      if (state.selectedRowKey !== undefined && state.selectedRowKey !== selectedRowKey) {
        selectedRowKey = state.selectedRowKey;
        selectionTouched = true;
      }
      if (state.kpiTrace !== undefined && !sameKpiTrace(state.kpiTrace, kpiTrace)) {
        kpiTrace = state.kpiTrace;
        selectionTouched = true;
      }
      const nextReadOnly = Boolean(state.readOnly);
      const readOnlyChanged = readOnly !== nextReadOnly;
      readOnly = nextReadOnly;
      const identity = takeoffWorkspaceProjectIdentity(store.project);
      const needsMount =
        !mounted ||
        renderedRevision !== store.revision ||
        renderedPage !== store.ui.page ||
        renderedIdentity !== identity;
      if (needsMount) {
        mount();
        return;
      }
      if (selectionTouched) {
        refreshQuantitiesPanel();
        return;
      }
      if (readOnlyChanged) renderInspector();
    },
    deactivate: unmount,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      unmount();
      headActions.replaceChildren();
      clear(panel);
    },
  };
}
