import { t, type MessageKey } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { QuantitySummary } from "../../../model/quantity";
import type { SummaryCardId } from "../../../model/types";
import { currentPageId } from "../../../model/pages";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  createQuantityFilterState,
  emptyQuantitySummaryCache,
  quantityFiltersFor,
  renderQuantityKpis,
  resolveQuantitySummary,
  takeoffExcludedNoticeCount,
  type QuantityTraceRequest,
} from "../../quantities";
import { helpTip } from "../../helpTip";
import { cachedSummary, summaryCardsElement, traceQuantity } from "../../schedules";
import { wasteEntriesForRows } from "../model";
import { showTrace, traceForRequest, traceRegionElement } from "./trace";

/**
 * The Overview lens: the same four KPI cards as the Takeoff tab, the Order
 * headline numbers, the outside-takeoff notice and deep links. Every control
 * here only navigates (a lens switch, the space register, or the Markups
 * outside-takeoff preset), so the lens stays fully usable in a view-only
 * session and opening it writes nothing.
 */

export interface OverviewCallbacks {
  /** Card Configure: lens switch for Walls/Doors, the space register for Rooms/Area. */
  onConfigureCard: (cardId: SummaryCardId) => void;
  /** Custom key-figure Configure: lands on the card's editor row in the Cards lens. */
  onConfigureCustomCard?: (cardId: string) => void;
  /** Opens the Order lens and focuses its table. */
  onOpenOrder: () => void;
  /** Opens the Objects lens on a category's waste/rounding override. */
  onEditWaste: (categoryId: string) => void;
  /** Whether the host can show the outside-takeoff Markups preset. */
  canShowExcluded: boolean;
  /** Shows the outside-takeoff preset; the dialog closes itself first. */
  onShowExcluded: () => void;
  /** Clears the quantity filters behind a trace's filtered group. */
  onClearFilters?: () => void;
}

function traceLabelForRequest(request: QuantityTraceRequest): string {
  switch (request.kind) {
    case "areaNet":
      return t("quantity.kpi.netArea");
    case "areaOrder":
      return t("quantity.kpi.orderArea");
    case "lengthOrder":
      return t("quantity.kpi.orderLength");
    case "rows":
      return t("quantity.kpi.rows");
    case "row":
      return `${request.row.categoryName} · ${
        request.row.countTypeLabel ?? t(`quantity.type.${request.row.type}` as MessageKey)
      }`;
    case "typeTotal":
      return t("quantity.totalOrder");
  }
}

/** The order summary behind the headline numbers, with fresh panel filters. */
export function overviewOrderSummary(): QuantitySummary | null {
  const project = store.project;
  if (!project) return null;
  const cache = resolveQuantitySummary({
    project,
    revision: store.revision,
    currentPage: currentPageId(project, store.ui.page),
    filters: createQuantityFilterState(),
    cache: emptyQuantitySummaryCache(),
  });
  return cache.summary;
}

function configureButton(label: string, aria: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "d-link small takeoff-dialog-link", label);
  button.type = "button";
  button.setAttribute("aria-label", aria);
  button.addEventListener("click", onClick);
  return button;
}

export function overviewSection(callbacks: OverviewCallbacks): HTMLElement {
  const project = store.project!;
  const root = el("section", "settings-section d-settings-section takeoff-dialog-overview");
  const heading = el("h3", "d-section-title", t("takeoffDialog.lens.overview"));
  heading.tabIndex = -1;
  heading.dataset.lensHeading = "overview";
  root.append(heading);
  root.append(el("p", "d-lead settings-note", t("takeoffDialog.overview.intro")));

  const summary = cachedSummary(store.revision, project);
  const traceRegion = traceRegionElement();
  const traceCallbacks = {
    onShowExcludedInMarkups: callbacks.canShowExcluded ? callbacks.onShowExcluded : undefined,
    onClearFilters: callbacks.onClearFilters,
  };
  root.append(
    summaryCardsElement(
      summary.cards,
      callbacks.onConfigureCard,
      "takeoff-dialog-card",
      (cardId) => {
        const current = store.project;
        if (!current) return;
        const card = summary.cards.find((entry) => entry.id === cardId);
        const label = `${t(`schedules.card.${cardId}` as MessageKey)}${card ? `: ${card.text} ${card.unit}` : ""}`;
        showTrace(
          traceRegion,
          traceQuantity(current, { kind: "card", cardId }),
          label,
          traceCallbacks,
        );
      },
      {
        customCards: summary.customCards,
        onConfigureCustom: callbacks.onConfigureCustomCard,
        onTraceCustom: (cardId) => {
          const current = store.project;
          if (!current) return;
          const card = summary.customCards.find((entry) => entry.id === cardId);
          const label = `${card?.name ?? cardId}${card ? `: ${card.text} ${card.unit}` : ""}`;
          showTrace(
            traceRegion,
            traceQuantity(current, { kind: "customCard", cardId }),
            label,
            traceCallbacks,
          );
        },
      },
    ),
  );
  root.append(traceRegion);

  const order = overviewOrderSummary();
  if (order) {
    const orderHeading = el("h4", "d-section-title", t("takeoffDialog.overview.orderTitle"));
    orderHeading.append(
      helpTip(t("takeoffDialog.overview.orderTitle"), t("takeoffDialog.help.orderNumbers")),
    );
    root.append(orderHeading);
    const freshFilters = quantityFiltersFor(
      currentPageId(project, store.ui.page),
      createQuantityFilterState(),
    );
    root.append(
      renderQuantityKpis(order, (request) => {
        const current = store.project;
        if (!current) return;
        showTrace(
          traceRegion,
          traceForRequest(current, request, freshFilters, order.totals),
          traceLabelForRequest(request),
          traceCallbacks,
        );
      }),
    );

    const excludedCount = takeoffExcludedNoticeCount(order);
    if (excludedCount > 0) {
      const notice = el("div", "quantity-notice takeoff-dialog-excluded d-notice is-warn");
      notice.setAttribute("role", "status");
      notice.innerHTML = icon("info", 12);
      notice.append(el("span", "", t("quantity.takeoffExcluded", { count: excludedCount })));
      if (callbacks.canShowExcluded) {
        const show = configureButton(
          t("common.show"),
          t("quantity.takeoffExcludedShow", { count: excludedCount }),
          callbacks.onShowExcluded,
        );
        show.classList.add("quantity-notice-action");
        notice.append(show);
      }
      root.append(notice);
    }

    root.append(el("h4", "d-section-title", t("takeoffDialog.overview.totalsTitle")));
    if (!order.totals.length) {
      root.append(el("p", "empty-note", t("quantity.empty")));
    } else {
      const list = el("ul", "takeoff-dialog-order-rows d-hair");
      for (const total of order.totals) {
        const typeLabel = t(`quantity.type.${total.type}` as MessageKey);
        const row = el("li", "takeoff-dialog-order-row d-hair-row");
        const valueText = `${formatNumber(total.orderQuantity, 2)} ${total.unit}`;
        const traceButton = el(
          "button",
          "d-link small takeoff-dialog-order-value takeoff-trace-value",
          valueText,
        ) as HTMLButtonElement;
        traceButton.type = "button";
        traceButton.setAttribute(
          "aria-label",
          t("quantity.traceRowAria", {
            category: t("quantity.totalOrder"),
            type: typeLabel,
            value: valueText,
          }),
        );
        traceButton.addEventListener("click", () => {
          const current = store.project;
          if (!current) return;
          showTrace(
            traceRegion,
            traceQuantity(current, { kind: "orderTotal", total, filters: freshFilters }),
            `${t("takeoffDialog.overview.totalOrder", { type: typeLabel })}: ${valueText}`,
            traceCallbacks,
          );
        });
        row.append(
          el(
            "span",
            "takeoff-dialog-order-label d-hair-label",
            t("takeoffDialog.overview.totalOrder", { type: typeLabel }),
          ),
          traceButton,
          configureButton(
            t("schedules.card.configure"),
            t("takeoffDialog.overview.orderConfigureAria", { type: typeLabel }),
            callbacks.onOpenOrder,
          ),
        );
        list.append(row);
      }
      root.append(list);
    }

    const wasteEntries = wasteEntriesForRows(order.rows);
    if (wasteEntries.length) {
      const wasteHeading = el("h4", "d-section-title", t("takeoffDialog.overview.wasteTitle"));
      wasteHeading.append(
        helpTip(t("takeoffDialog.overview.wasteTitle"), t("takeoffDialog.help.wasteByObject")),
      );
      root.append(wasteHeading);
      const list = el("ul", "takeoff-dialog-order-rows d-hair");
      for (const entry of wasteEntries) {
        const row = el("li", "takeoff-dialog-order-row d-hair-row");
        row.append(
          el(
            "span",
            "takeoff-dialog-order-label d-hair-label",
            t("takeoffDialog.overview.wasteLine", {
              name: entry.categoryName,
              waste: formatNumber(entry.wastePercent, 2),
              rounding: formatNumber(entry.roundingStep, 2),
            }),
          ),
          configureButton(
            t("schedules.card.configure"),
            t("takeoffDialog.overview.wasteAria", { name: entry.categoryName }),
            () => callbacks.onEditWaste(entry.categoryId),
          ),
        );
        list.append(row);
      }
      root.append(list);
    }
  }
  return root;
}
