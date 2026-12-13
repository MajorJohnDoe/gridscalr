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
  renderQuantityKpis,
  resolveQuantitySummary,
  takeoffExcludedNoticeCount,
} from "../../quantities";
import { cachedSummary, summaryCardsElement } from "../../schedules";
import { wasteEntriesForRows } from "../model";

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
  /** Opens the Order lens and focuses its table. */
  onOpenOrder: () => void;
  /** Opens the Objects lens on a category's waste/rounding override. */
  onEditWaste: (categoryId: string) => void;
  /** Whether the host can show the outside-takeoff Markups preset. */
  canShowExcluded: boolean;
  /** Shows the outside-takeoff preset; the dialog closes itself first. */
  onShowExcluded: () => void;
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
  const button = el("button", "btn btn-small btn-ghost takeoff-dialog-link", label);
  button.type = "button";
  button.setAttribute("aria-label", aria);
  button.addEventListener("click", onClick);
  return button;
}

export function overviewSection(callbacks: OverviewCallbacks): HTMLElement {
  const project = store.project!;
  const root = el("section", "settings-section takeoff-dialog-overview");
  const heading = el("h3", "", t("takeoffDialog.lens.overview"));
  heading.tabIndex = -1;
  heading.dataset.lensHeading = "overview";
  root.append(heading);
  root.append(el("p", "settings-note", t("takeoffDialog.overview.intro")));

  const summary = cachedSummary(store.revision, project);
  root.append(summaryCardsElement(summary.cards, callbacks.onConfigureCard, "takeoff-dialog-card"));

  const order = overviewOrderSummary();
  if (order) {
    root.append(el("h4", "", t("takeoffDialog.overview.orderTitle")));
    root.append(renderQuantityKpis(order));

    const excludedCount = takeoffExcludedNoticeCount(order);
    if (excludedCount > 0) {
      const notice = el("div", "quantity-notice takeoff-dialog-excluded");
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

    root.append(el("h4", "", t("takeoffDialog.overview.totalsTitle")));
    if (!order.totals.length) {
      root.append(el("p", "empty-note", t("quantity.empty")));
    } else {
      const list = el("ul", "takeoff-dialog-order-rows");
      for (const total of order.totals) {
        const typeLabel = t(`quantity.type.${total.type}` as MessageKey);
        const row = el("li", "takeoff-dialog-order-row");
        row.append(
          el(
            "span",
            "takeoff-dialog-order-label",
            t("takeoffDialog.overview.totalOrder", { type: typeLabel }),
          ),
          el(
            "span",
            "takeoff-dialog-order-value",
            `${formatNumber(total.orderQuantity, 2)} ${total.unit}`,
          ),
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
      root.append(el("h4", "", t("takeoffDialog.overview.wasteTitle")));
      const list = el("ul", "takeoff-dialog-order-rows");
      for (const entry of wasteEntries) {
        const row = el("li", "takeoff-dialog-order-row");
        row.append(
          el(
            "span",
            "takeoff-dialog-order-label",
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
