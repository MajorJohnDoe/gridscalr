import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { mountQuantities, unmountQuantities } from "../../quantities";
import { fieldsSection, objectsSection, tablesSection } from "../../takeoffSettings";
import { disableEditingControls } from "../../viewOnly";
import { cardObjectFocusId, type TakeoffLens } from "../model";
import { overviewSection, type OverviewCallbacks } from "./overview";

/**
 * Lens bodies of the unified takeoff workspace. Objekt, Fält and Tabeller
 * mount the hub's own section builders (`takeoffSettings` index) and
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
      switcher.show("objects", objectId ? `tr[data-object-id="${objectId}"] input` : undefined);
    },
    onOpenOrder: () => switcher.show("order", ".quantity-table-wrap"),
    onEditWaste: (categoryId) =>
      switcher.show("objects", `tr[data-object-id="${categoryId}"] .category-override-input`),
    canShowExcluded: Boolean(host.onShowTakeoffExcluded),
    onShowExcluded: () => host.onShowTakeoffExcluded?.(),
  };
}

/**
 * Applies the view-only rule to one mounted lens: every form control is
 * disabled with the named reason, except the read-only view controls of the
 * Objects lens (its search and type segment only narrow what is shown) —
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
    ".takeoff-object-search, .takeoff-object-segment button",
  )) {
    (viewControl as HTMLInputElement).disabled = false;
    viewControl.removeAttribute("aria-describedby");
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
    case "objects":
      container.append(focusableHeading(objectsSection()));
      applyViewOnlyToLens(container, reasonId);
      break;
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
    case "order": {
      const orderHost = el("div", "takeoff-dialog-order-host");
      container.append(orderHost);
      mountQuantities(orderHost, {
        onShowTakeoffExcluded: host.onShowTakeoffExcluded
          ? () => host.onShowTakeoffExcluded?.()
          : undefined,
      });
      break;
    }
  }
}
