import { t } from "../../i18n";
import type { PageId, PageSize } from "../../model/types";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { OpenPageCloseLayer } from "./closeLayer";
import { HoverPreview } from "./hoverPreview";
import { horizontalWheelScroll, tabFocusIndex, tabKeyboardCommand } from "./model";
import { TabDragController } from "./tabDrag";

/** One rendered tab: display data only, resolved from the project by the controller. */
export interface OpenPagesTabView {
  pageId: PageId;
  /** 1-based display number, never an identity. */
  page: number;
  name: string;
  pinned: boolean;
  active: boolean;
}

/** Where a pointer opened the tab menu. */
export interface OpenPagesTabMenuPoint {
  x: number;
  y: number;
}

export interface OpenPagesRowHandlers {
  activate: (pageId: PageId) => void;
  close: (pageId: PageId) => void;
  menu: (pageId: PageId, anchor: HTMLElement, at?: OpenPagesTabMenuPoint) => void;
  overflow: (anchor: HTMLElement) => void;
  /** Applies one session-only tab reorder; the project is never touched. */
  reorder: (pageId: PageId, insertionIndex: number) => void;
  /** Shared thumbnail cache read, used for the hover preview. */
  thumbnailNow: (page: number) => string | null;
  thumbnailRequest: (page: number) => Promise<string | null>;
  pageSize: (page: number) => PageSize | undefined;
}

interface FocusKey {
  pageId?: string;
  kind: string;
}

/**
 * The N4 open-pages row. It owns the DOM below its mount and re-renders only
 * itself when a tab changes, so the shell, the Pages panel and the canvas are
 * never rebuilt for a tab.
 *
 * The tablist owns only `role="tab"` elements. Close controls live in a sibling
 * overlay inside the same scroll track, positioned over each tab, so the
 * tablist stays a valid accessibility parent. The overlay scrolls with the
 * tabs; focus and the list scroll position survive a render.
 */
export class OpenPagesRow {
  private readonly label: HTMLElement;
  private readonly scroll: HTMLElement;
  private readonly track: HTMLElement;
  private readonly list: HTMLElement;
  private readonly closeLayer: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly overflow: HTMLButtonElement;
  private signature = "";
  private lastActivePageId: string | null = null;
  /** The one tab that carries `tabindex=0` in the roving tablist. */
  private rovingPageId: string | null = null;
  private tabs: readonly OpenPagesTabView[] = [];
  private pressActive = false;
  private pinTarget = false;
  private readonly closes: OpenPageCloseLayer;
  private readonly drag: TabDragController;
  private readonly preview: HoverPreview;
  private readonly onPointerOver = (event: PointerEvent) => this.pointerOver(event);
  private readonly onPointerLeave = () => this.pointerLeave();
  private readonly onPointerDown = (event: PointerEvent) => this.pointerDown(event);
  private readonly onWindowPointerUp = () => this.pointerUp();
  private readonly onWheel = (event: WheelEvent) => this.wheel(event);
  private readonly resizeObserver: ResizeObserver | null = null;

  constructor(
    private readonly mount: HTMLElement,
    private readonly handlers: OpenPagesRowHandlers,
  ) {
    this.mount.classList.add("open-pages-row");
    this.mount.setAttribute("role", "navigation");
    this.mount.hidden = true;
    this.label = el("span", "open-pages-label");
    this.scroll = el("div", "open-pages-scroll");
    this.track = el("div", "open-pages-track");
    this.list = el("div", "open-pages-tablist");
    this.list.setAttribute("role", "tablist");
    this.list.setAttribute("aria-orientation", "horizontal");
    this.closeLayer = el("div", "open-page-close-layer");
    this.track.append(this.list, this.closeLayer);
    this.scroll.append(this.track);
    this.hint = el("span", "open-pages-hint");
    this.overflow = el("button", "open-pages-overflow");
    this.overflow.type = "button";
    this.overflow.dataset.kind = "overflow";
    this.overflow.innerHTML = icon("chevronsRight", 14);
    this.overflow.addEventListener("click", () => this.handlers.overflow(this.overflow));
    this.scroll.addEventListener("pointerover", this.onPointerOver);
    this.scroll.addEventListener("pointerleave", this.onPointerLeave);
    this.scroll.addEventListener("pointerdown", this.onPointerDown);
    this.mount.addEventListener("wheel", this.onWheel, { passive: false });
    this.mount.append(this.label, this.scroll, this.hint, this.overflow);
    this.closes = new OpenPageCloseLayer(
      this.closeLayer,
      this.list,
      (pageId) => this.handlers.close(pageId),
      (pageId, anchor, at) => this.openMenu(pageId, anchor, at),
    );
    this.drag = new TabDragController((pageId, insertionIndex) =>
      this.handlers.reorder(pageId as PageId, insertionIndex),
    );
    this.preview = new HoverPreview({
      now: (page) => this.handlers.thumbnailNow(page),
      request: (page) => this.handlers.thumbnailRequest(page),
      size: (page) => this.handlers.pageSize(page),
    });
    window.addEventListener("pointerup", this.onWindowPointerUp);
    window.addEventListener("pointercancel", this.onWindowPointerUp);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.closes.position());
      this.resizeObserver.observe(this.list);
    }
    this.relabel();
  }

  /** Drops listeners, the size observer and the hover preview when stopped. */
  dispose(): void {
    this.resizeObserver?.disconnect();
    this.scroll.removeEventListener("pointerover", this.onPointerOver);
    this.scroll.removeEventListener("pointerleave", this.onPointerLeave);
    this.scroll.removeEventListener("pointerdown", this.onPointerDown);
    this.mount.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("pointerup", this.onWindowPointerUp);
    window.removeEventListener("pointercancel", this.onWindowPointerUp);
    this.drag.detach();
    this.preview.dispose();
  }

  /** The row element, used as the drop target for a page-card pin drag. */
  get element(): HTMLElement {
    return this.mount;
  }

  /** Highlights the row while a page card is dragged over it. */
  setPinTarget(active: boolean): void {
    if (this.pinTarget === active) return;
    this.pinTarget = active;
    this.mount.classList.toggle("is-pin-target", active);
    this.updateHoverSuspension();
  }

  /** Re-applies the active language without rebuilding the rest of the shell. */
  relabel(): void {
    this.label.textContent = t("openPages.label");
    this.mount.setAttribute("aria-label", t("openPages.rowAria"));
    this.list.setAttribute("aria-label", t("openPages.tablistAria"));
    this.hint.textContent = t("openPages.hint");
    this.overflow.title = t("openPages.overflowHint");
    this.overflow.setAttribute("aria-label", t("openPages.overflow"));
  }

  render(tabs: readonly OpenPagesTabView[], force = false): void {
    this.relabel();
    this.mount.hidden = tabs.length === 0;
    const signature = JSON.stringify(tabs);
    if (!force && signature === this.signature) return;
    this.signature = signature;
    this.tabs = tabs;
    this.preview.leave();
    const scrollLeft = this.scroll.scrollLeft;
    const focus = this.captureFocus();
    if (!focus && !this.mount.contains(document.activeElement)) this.rovingPageId = null;
    this.rovingPageId = tabs.some((tab) => tab.pageId === this.rovingPageId)
      ? this.rovingPageId
      : (tabs.find((tab) => tab.active)?.pageId ?? tabs[0]?.pageId ?? null);
    this.list.replaceChildren();
    const closable = tabs.length > 1;
    for (const tab of tabs) this.list.append(this.tabNode(tab, closable));
    this.closes.render(tabs, closable);
    this.scroll.scrollLeft = scrollLeft;
    this.restoreFocus(focus);
    this.closes.position();
    this.drag.bind(
      this.list,
      this.scroll,
      tabs.map((tab) => ({ pageId: tab.pageId })),
    );
    this.drag.afterRender();
    const activePageId = tabs.find((tab) => tab.active)?.pageId ?? null;
    if (activePageId !== this.lastActivePageId) {
      this.lastActivePageId = activePageId;
      const active = this.list.querySelector<HTMLElement>(".open-page-tab-cell.is-active");
      if (active && typeof active.scrollIntoView === "function") {
        active.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  }

  private tabNode(tab: OpenPagesTabView, closable: boolean): HTMLElement {
    const cell = el(
      "div",
      `open-page-tab-cell${tab.active ? " is-active" : ""}${tab.pinned ? "" : " is-preview"}${
        closable ? " is-closable" : ""
      }`,
    );
    cell.dataset.pageId = tab.pageId;
    cell.setAttribute("role", "presentation");

    const button = el("button", "open-page-tab");
    button.type = "button";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(tab.active));
    button.tabIndex = tab.pageId === this.rovingPageId ? 0 : -1;
    button.dataset.pageId = tab.pageId;
    button.dataset.kind = "tab";
    button.title = tab.name;
    button.addEventListener("click", () => this.handlers.activate(tab.pageId));
    button.addEventListener("focus", () => this.setRoving(tab.pageId));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      this.openMenu(tab.pageId, button, { x: event.clientX, y: event.clientY });
    });
    button.addEventListener("keydown", (event) => this.handleTabKey(event, tab, closable));

    const numeral = el("span", "open-page-numeral", String(tab.page));
    const name = el("span", "open-page-name", tab.name);
    button.append(numeral, name);
    if (!tab.pinned) {
      const pin = el("span", "open-page-pin");
      pin.innerHTML = icon("pin", 12);
      pin.setAttribute("aria-hidden", "true");
      pin.title = t("openPages.previewPin");
      button.append(pin, el("span", "open-pages-sr-only", t("openPages.previewPin")));
    }
    cell.append(button);
    return cell;
  }

  private pointerOver(event: PointerEvent): void {
    const target = event.target as HTMLElement | null;
    const owner = target?.closest<HTMLElement>("[data-page-id]");
    const pageId = owner?.dataset.pageId ?? null;
    this.closes.setHover(pageId);
    if (!pageId) {
      this.preview.leave();
      return;
    }
    const tab = this.tabs.find((entry) => entry.pageId === pageId);
    if (!tab) {
      this.preview.leave();
      return;
    }
    const anchor =
      this.list.querySelector<HTMLElement>(
        `.open-page-tab[data-page-id="${CSS.escape(pageId)}"]`,
      ) ?? owner;
    if (anchor) this.preview.hover(pageId, tab.page, anchor, event.pointerType);
  }

  private pointerLeave(): void {
    this.closes.setHover(null);
    this.preview.leave();
  }

  /** A press on a tab suppresses the hover preview until the pointer is up. */
  private pointerDown(event: PointerEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest(".open-page-tab")) return;
    this.pressActive = true;
    this.updateHoverSuspension();
  }

  private pointerUp(): void {
    if (!this.pressActive) return;
    this.pressActive = false;
    this.updateHoverSuspension();
  }

  private updateHoverSuspension(): void {
    if (this.pressActive || this.pinTarget) this.preview.suspend();
    else this.preview.resume();
  }

  private openMenu(pageId: PageId, anchor: HTMLElement, at?: OpenPagesTabMenuPoint): void {
    this.preview.leave();
    this.handlers.menu(pageId, anchor, at);
  }

  /**
   * A wheel over the row scrolls it sideways: the vertical wheel is treated as
   * horizontal, and a horizontal wheel or Shift+wheel scrolls directly. The
   * canvas, the active tab and the focused tab are untouched.
   */
  private wheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) return;
    const amount = horizontalWheelScroll(event, this.scroll.clientWidth);
    if (amount === null) return;
    event.preventDefault();
    this.scroll.scrollLeft += amount;
  }

  /** Puts focus back on the active tab after a menu command re-renders. */
  focusActive(): void {
    const active = this.list.querySelector<HTMLButtonElement>(
      '.open-page-tab-cell.is-active [role="tab"]',
    );
    const target = active ?? this.list.querySelector<HTMLButtonElement>('[role="tab"]');
    if (!target) return;
    target.focus({ preventScroll: false });
    if (target.dataset.pageId) this.setRoving(target.dataset.pageId);
  }

  /** Puts focus back on one named tab, for example after Move left/right. */
  focusTab(pageId: PageId): void {
    const target = this.list.querySelector<HTMLButtonElement>(
      `.open-page-tab[data-page-id="${CSS.escape(pageId)}"]`,
    );
    if (!target) return;
    target.focus({ preventScroll: false });
    this.setRoving(pageId);
  }

  /**
   * Keyboard model for one tab. The tablist is roving: arrows move focus and
   * the tabindex, Enter/Space activate, Delete/Backspace close when possible,
   * and Shift+F10 or the ContextMenu key open the tab menu.
   */
  private handleTabKey(event: KeyboardEvent, tab: OpenPagesTabView, closable: boolean): void {
    const command = tabKeyboardCommand(event);
    if (!command) return;
    if (command === "close" && !closable) {
      // The last tab cannot close, but the key is still claimed so it cannot
      // fall through to history navigation.
      event.preventDefault();
      return;
    }
    event.preventDefault();
    switch (command) {
      case "activate":
        this.handlers.activate(tab.pageId);
        return;
      case "close":
        this.handlers.close(tab.pageId);
        return;
      case "menu":
        this.openMenu(tab.pageId, event.currentTarget as HTMLElement);
        return;
      case "focusNext":
      case "focusPrevious":
        this.moveFocus(tab.pageId, command === "focusNext" ? 1 : -1);
        return;
    }
  }

  /** Moves focus and the roving tabindex, wrapping at both ends of the list. */
  private moveFocus(pageId: string, direction: -1 | 1): void {
    const tabs = [...this.list.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const index = tabs.findIndex((tab) => tab.dataset.pageId === pageId);
    if (index < 0) return;
    const target = tabs[tabFocusIndex(index, tabs.length, direction)];
    if (!target) return;
    if (target.dataset.pageId) this.setRoving(target.dataset.pageId);
    target.focus({ preventScroll: true });
  }

  /** Exactly one tab carries `tabindex=0`; the focused tab owns it. */
  private setRoving(pageId: string): void {
    if (this.rovingPageId === pageId) return;
    this.rovingPageId = pageId;
    for (const tab of this.list.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
      tab.tabIndex = tab.dataset.pageId === pageId ? 0 : -1;
    }
  }

  private captureFocus(): FocusKey | null {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !this.mount.contains(active)) return null;
    if (active.dataset.kind === "overflow") return { kind: "overflow" };
    return { pageId: active.dataset.pageId, kind: active.dataset.kind ?? "" };
  }

  private restoreFocus(focus: FocusKey | null): void {
    if (!focus) return;
    let target: HTMLElement | null = null;
    if (focus.kind === "overflow") target = this.overflow;
    else if (focus.pageId) {
      target = this.mount.querySelector<HTMLElement>(
        `[data-page-id="${focus.pageId}"][data-kind="${focus.kind}"]`,
      );
    }
    if (!target) {
      target = this.list.querySelector<HTMLElement>('.open-page-tab-cell.is-active [role="tab"]');
    }
    target?.focus({ preventScroll: true });
  }
}
