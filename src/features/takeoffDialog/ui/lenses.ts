import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { mountQuantities, resetQuantityPanelFilters, unmountQuantities } from "../../quantities";
import { cardsSection, fieldsSection, objectsSection, tablesSection } from "../../takeoffSettings";
import { disableEditingControls } from "../../viewOnly";
import { cardObjectFocusId, type TakeoffLens } from "../model";
import { overviewSection, type OverviewCallbacks } from "./overview";
import { showTrace, traceForRequest, traceRegionElement } from "./trace";

/**
 * Lens bodies of the unified takeoff workspace. Objekt, Fält, Tabeller and
 * Kort mount the hub's own section builders (`takeoffSettings` index) and
 * Beställning mounts the quantities panel, so both surfaces share one
 * editor and one store — there is no second implementation to drift.
 */

export interface LensHost {
  /** Repaints the shell after a nested editor returns (fields, builder). */
  refresh: () => void;
  /** Opens the space register for the Rooms/Area cards; host-owned. */
  openSpaces?: () => void;
  /** Closes this dialog, then shows the outside-takeoff Markups preset. */
  onShowTakeoffExcluded?: () => void;
}

export interface LensSwitch {
  /** Switches the active lens, optionally focusing a control inside it. */
  show: (lens: TakeoffLens, focusSelector?: string) => void;
}

export function switchLensWithCallbacks(host: LensHost, switcher: LensSwitch): OverviewCallbacks {
  return {
    onConfigureCard: (cardId) => {
      if (cardId === "rooms" || cardId === "area") {
        host.openSpaces?.();
        return;
      }
      const project = store.project;
      if (!project) return;
      // The fed-by editors live in the hub's Cards tab; the owning lens here
      // is Objects, so the deep link lands on the feeding object's row.
      const objectId = cardObjectFocusId(project, cardId);
      switcher.show(
        "objects",
        objectId
          ? `tr[data-object-id="${objectId}"] [data-object-control="name"], [data-edit-for="${objectId}"] [data-object-control="name"]`
          : undefined,
      );
    },
    onConfigureCustomCard: (cardId) => switcher.show("cards", `[data-custom-card-id="${cardId}"]`),
    onOpenOrder: () => switcher.show("order", ".quantity-table-wrap"),
    onEditWaste: (categoryId) =>
      switcher.show("objects", `[data-edit-for="${categoryId}"] [data-object-control="waste"]`),
    canShowExcluded: Boolean(host.onShowTakeoffExcluded),
    onShowExcluded: () => host.onShowTakeoffExcluded?.(),
    onClearFilters: () => {
      resetQuantityPanelFilters();
      switcher.show("order", ".quantity-table-wrap");
    },
  };
}

/**
 * Applies the view-only rule to one mounted lens: every form control is
 * disabled with the named reason, except the read-only view controls of the
 * Objects lens (its search and type segment only narrow what is shown, and
 * help-tip triggers only explain) —
 * the same disclosure exception the inspector applies. The Beställning lens
 * keeps its filters for the same reason: they change the view, never the
 * project, exactly as in the standalone Order dialog.
 */
export function applyViewOnlyToLens(root: HTMLElement, reasonId: string): void {
  if (!store.readOnly) return;
  disableEditingControls(root, true);
  const reason = t("viewOnly.disabled");
  for (const control of root.querySelectorAll<HTMLElement>("input, select, textarea, button")) {
    const elControl = control as HTMLInputElement | HTMLButtonElement;
    if (!elControl.disabled) continue;
    if (!elControl.title) elControl.title = reason;
    elControl.setAttribute("aria-describedby", reasonId);
  }
  for (const viewControl of root.querySelectorAll<HTMLElement>(
    ".takeoff-object-search input, .takeoff-object-segment button, .help-tip-trigger",
  )) {
    (viewControl as HTMLInputElement).disabled = false;
    viewControl.removeAttribute("aria-describedby");
    // The disabled pass above stamped the view-only reason as a native
    // title; an exempt control must not keep it — the native tooltip would
    // compete with the control's own explanation (for a help trigger, its
    // popup) and reads as a stale description. A control's own title,
    // present before this pass, is not the reason string and stays.
    if (viewControl.title === reason) viewControl.removeAttribute("title");
  }
  const heading = root.querySelector<HTMLElement>("h3, h4");
  if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1;
}

/** Mounts one lens body into `container`; callers own the nav and focus. */
export function mountLens(
  container: HTMLElement,
  lens: TakeoffLens,
  host: LensHost,
  switcher: LensSwitch,
  reasonId: string,
  focusSelector?: string,
): void {
  unmountQuantities();
  container.replaceChildren();
  const focusableHeading = (node: HTMLElement): HTMLElement => {
    const heading = node.querySelector<HTMLElement>("h3");
    if (heading) {
      heading.tabIndex = -1;
      heading.dataset.lensHeading = lens;
    }
    return node;
  };
  switch (lens) {
    case "overview":
      container.append(overviewSection(switchLensWithCallbacks(host, switcher)));
      break;
    case "objects": {
      const match = focusSelector?.match(/data-edit-for="([^"]+)"/);
      const focusId = match?.[1];
      const focusControl = focusSelector?.includes('data-object-control="waste"')
        ? "waste"
        : focusSelector?.includes('data-object-control="rounding"')
          ? "rounding"
          : focusSelector?.includes('data-object-control="glyph"')
            ? "glyph"
            : focusSelector?.includes(".category-override-input")
              ? "waste"
              : "name";
      container.append(focusableHeading(objectsSection(focusId, "lens", focusControl)));
      applyViewOnlyToLens(container, reasonId);
      break;
    }
    case "fields":
      container.append(
        focusableHeading(
          fieldsSection(() => {
            host.refresh();
            switcher.show("fields");
          }),
        ),
      );
      applyViewOnlyToLens(container, reasonId);
      break;
    case "tables":
      container.append(
        focusableHeading(
          tablesSection(() => {
            host.refresh();
            switcher.show("tables");
          }),
        ),
      );
      applyViewOnlyToLens(container, reasonId);
      break;
    case "cards":
      container.append(focusableHeading(cardsSection()));
      applyViewOnlyToLens(container, reasonId);
      break;
    case "order": {
      const orderHost = el("div", "takeoff-dialog-order-host");
      const traceRegion = traceRegionElement();
      container.append(traceRegion, orderHost);
      const mountOrder = () => {
        mountQuantities(orderHost, {
          onShowTakeoffExcluded: host.onShowTakeoffExcluded
            ? () => host.onShowTakeoffExcluded?.()
            : undefined,
          onTraceQuantity: (request, filters) => {
            const project = store.project;
            if (!project) return;
            // The totals behind this click come from the live summary the
            // panel rendered; recompute it under the same filters so a KPI
            // click traces the numbers actually on screen.
            const label =
              request.kind === "row"
                ? `${request.row.categoryName} · ${request.row.countTypeLabel ?? t(`quantity.type.${request.row.type}` as MessageKey)}`
                : request.kind === "typeTotal"
                  ? t("quantity.totalOrder")
                  : request.kind === "rows"
                    ? t("quantity.kpi.rows")
                    : request.kind === "lengthOrder"
                      ? t("quantity.kpi.orderLength")
                      : request.kind === "areaNet"
                        ? t("quantity.kpi.netArea")
                        : t("quantity.kpi.orderArea");
            showTrace(traceRegion, traceForRequest(project, request, filters, []), label, {
              onShowExcludedInMarkups: host.onShowTakeoffExcluded
                ? () => host.onShowTakeoffExcluded?.()
                : undefined,
              onClearFilters: () => {
                resetQuantityPanelFilters();
                traceRegion.replaceChildren();
                traceRegion.hidden = true;
                mountOrder();
              },
              onRestored: () => {
                traceRegion.replaceChildren();
                traceRegion.hidden = true;
                mountOrder();
              },
            });
          },
        });
      };
      mountOrder();
      break;
    }
  }
}
