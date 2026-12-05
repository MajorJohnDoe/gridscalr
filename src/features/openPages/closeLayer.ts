import { t } from "../../i18n";
import type { PageId } from "../../model/types";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import type { OpenPagesTabMenuPoint } from "./model";

/**
 * The close controls of the open-page tabs.
 *
 * They live in a sibling overlay of the tablist, never inside it, so the
 * tablist owns only `role="tab"` elements. Each control is positioned over the
 * right edge of its tab and scrolls with the track. Hover state is kept here so
 * a row re-render cannot lose it.
 */

export interface CloseTabView {
  pageId: PageId;
  name: string;
  active: boolean;
}

export class OpenPageCloseLayer {
  private hoveredPageId: string | null = null;

  constructor(
    private readonly layer: HTMLElement,
    private readonly list: HTMLElement,
    private readonly onClose: (pageId: PageId) => void,
    private readonly onMenu: (
      pageId: PageId,
      anchor: HTMLElement,
      at: OpenPagesTabMenuPoint,
    ) => void,
  ) {}

  /** Rebuilds one control per tab; the last tab has nothing to close. */
  render(tabs: readonly CloseTabView[], closable: boolean): void {
    this.layer.replaceChildren();
    if (closable) for (const tab of tabs) this.layer.append(this.node(tab));
    this.position();
  }

  /** Places each close control over the right edge of its tab in the track. */
  position(): void {
    for (const close of this.layer.querySelectorAll<HTMLElement>(".open-page-close")) {
      const cell = this.list.querySelector<HTMLElement>(
        `.open-page-tab-cell[data-page-id="${close.dataset.pageId}"]`,
      );
      if (!cell) continue;
      close.style.left = `${cell.offsetLeft + cell.offsetWidth - 26}px`;
      close.style.top = `${cell.offsetTop + (cell.offsetHeight - 24) / 2}px`;
    }
  }

  /** Reveals the close control of the tab under the pointer. */
  setHover(pageId: string | null): void {
    if (this.hoveredPageId === pageId) return;
    this.hoveredPageId = pageId;
    for (const close of this.layer.querySelectorAll<HTMLElement>(".open-page-close")) {
      close.classList.toggle("is-hover", close.dataset.pageId === pageId);
    }
  }

  private node(tab: CloseTabView): HTMLButtonElement {
    const close = el(
      "button",
      tab.pageId === this.hoveredPageId ? "open-page-close is-hover" : "open-page-close",
    );
    if (tab.active) close.classList.add("is-active");
    close.type = "button";
    close.dataset.pageId = tab.pageId;
    close.dataset.kind = "close";
    close.setAttribute("aria-label", t("openPages.closeTab", { name: tab.name }));
    close.title = t("openPages.closeTab", { name: tab.name });
    close.innerHTML = icon("close", 12);
    close.addEventListener("click", (event) => {
      event.stopPropagation();
      this.onClose(tab.pageId);
    });
    // The control overlays the tab's right edge, so it must open the same tab
    // menu; otherwise a right-click there falls through to the native menu.
    close.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onMenu(tab.pageId, close, { x: event.clientX, y: event.clientY });
    });
    return close;
  }
}
