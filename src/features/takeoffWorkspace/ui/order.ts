import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { mountQuantities, unmountQuantities } from "../../quantities";
import type { TakeoffQuantityExportKind } from "../model/order";

/**
 * Beställning host of the takeoff workspace. The left rail mounts the existing
 * production quantity filters into the shared quantities panel state and
 * engine, and the center mounts its live KPIs, notices and summary table. The
 * header forwards the three existing quantity report export kinds to the host.
 * Row selection/trace inspector belongs to L4b1b; the empty inspector stays a
 * hidden mount point until then.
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
}

export interface OrderViewRenderState {
  active: boolean;
}

export interface OrderView {
  panel: HTMLElement;
  headActions: HTMLElement;
  render: (state: OrderViewRenderState) => void;
  deactivate: () => void;
  dispose: () => void;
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

  const inspector = el("aside", "tws-inspector");
  inspector.setAttribute("aria-label", t("takeoffWorkspace.inspectorAria", { view: label }));
  inspector.dataset.twsMount = "order-inspector";
  inspector.hidden = true;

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

  const mount = (): void => {
    mountQuantities(host, {
      rail: filterHost,
      ...(options.onShowTakeoffExcluded
        ? { onShowTakeoffExcluded: options.onShowTakeoffExcluded }
        : {}),
    });
    mounted = true;
    renderedRevision = store.revision;
    renderedPage = store.ui.page;
  };

  const unmount = (): void => {
    if (!mounted) return;
    mounted = false;
    renderedRevision = null;
    renderedPage = null;
    unmountQuantities();
    clear(host);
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
      if (!mounted || renderedRevision !== store.revision || renderedPage !== store.ui.page) {
        mount();
      }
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
