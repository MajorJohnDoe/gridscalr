import type { PageSize } from "../../model/types";
import { el } from "../../ui/dom";

/**
 * The decorative page preview shown after a tab is hovered.
 *
 * One element, one pending request and one timer: a hover asks the shared
 * `PageThumbnailService` for the page only after the delay, so moving across a
 * row never queues every tab. A cached preview appears immediately; otherwise
 * the box is shown while the service renders one page. Leaving the tab, a
 * press, an open menu or a page-card drop cancels the timer and ignores a
 * result that lands later. The element is `aria-hidden`; the tab's title stays
 * the accessible name.
 */

export interface HoverPreviewHost {
  /** Shared service cache read; null when the page still has to render. */
  now: (page: number) => string | null;
  /** Shared service request; one render at a time, yielding to the canvas. */
  request: (page: number) => Promise<string | null>;
  /** Page size for the preview's aspect ratio when it is already known. */
  size: (page: number) => PageSize | undefined;
}

export const HOVER_PREVIEW_DELAY_MS = 300;
const PREVIEW_WIDTH = 132;

interface HoverTarget {
  pageId: string;
  page: number;
  anchor: HTMLElement;
}

/** Coarse pointers have no hover; the media query is read on every hover. */
function coarsePointer(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

/** One menu at a time: a popover anywhere on screen suppresses the preview. */
function menuOpen(): boolean {
  return Boolean(document.querySelector(".popover"));
}

export class HoverPreview {
  private readonly box: HTMLElement;
  private readonly image: HTMLImageElement;
  private timer: number | null = null;
  private token = 0;
  private target: HoverTarget | null = null;
  private suspended = false;

  constructor(private readonly host: HoverPreviewHost) {
    this.box = el("div", "open-page-preview");
    this.box.hidden = true;
    this.box.setAttribute("aria-hidden", "true");
    this.image = el("img", "open-page-preview-image");
    this.image.alt = "";
    this.image.draggable = false;
    this.image.decoding = "async";
    this.image.hidden = true;
    this.box.append(this.image);
    document.body.append(this.box);
  }

  /** Starts the delay for one tab; a repeated hover on it does nothing. */
  hover(pageId: string, page: number, anchor: HTMLElement, pointerType = "mouse"): void {
    if (pointerType === "touch" || coarsePointer() || this.suspended) {
      this.leave();
      return;
    }
    if (this.box.hidden === false && this.target?.pageId === pageId) return;
    this.clearTimer();
    this.token += 1;
    this.target = { pageId, page, anchor };
    this.timer = window.setTimeout(() => {
      this.timer = null;
      void this.show();
    }, HOVER_PREVIEW_DELAY_MS);
  }

  /** Cancels the delay and hides the preview when the pointer leaves. */
  leave(): void {
    this.clearTimer();
    this.token += 1;
    this.target = null;
    this.hide();
  }

  /** A press or a page-card drop suppresses hover until it ends. */
  suspend(): void {
    this.suspended = true;
    this.leave();
  }

  resume(): void {
    this.suspended = false;
  }

  /** Hides the box without clearing the target; callers reset state first. */
  hide(): void {
    this.box.hidden = true;
    this.image.hidden = true;
    this.image.removeAttribute("src");
    this.box.classList.remove("is-loading");
  }

  dispose(): void {
    this.leave();
    this.box.remove();
  }

  private clearTimer(): void {
    if (this.timer === null) return;
    window.clearTimeout(this.timer);
    this.timer = null;
  }

  private async show(): Promise<void> {
    const target = this.target;
    if (!target || this.suspended || menuOpen()) return;
    const token = this.token;
    this.position(target);
    this.box.hidden = false;
    this.box.classList.add("is-loading");
    const cached = this.host.now(target.page);
    if (cached) {
      this.apply(token, cached);
      return;
    }
    const url = await this.host.request(target.page);
    this.apply(token, url);
  }

  private apply(token: number, url: string | null): void {
    if (token !== this.token || !this.target) return;
    if (!url) {
      this.hide();
      return;
    }
    this.image.src = url;
    this.image.hidden = false;
    this.box.classList.remove("is-loading");
  }

  private position(target: HoverTarget): void {
    const rect = target.anchor.getBoundingClientRect();
    const size = this.host.size(target.page);
    const ratio = size && size.width > 0 ? size.height / size.width : 1.414;
    const width = PREVIEW_WIDTH;
    const height = Math.max(64, Math.min(188, Math.round(width * ratio)));
    this.box.style.width = `${width}px`;
    this.box.style.height = `${height}px`;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left));
    const top =
      rect.bottom + 6 + height > window.innerHeight - 8 ? rect.top - height - 6 : rect.bottom + 6;
    this.box.style.left = `${Math.round(left)}px`;
    this.box.style.top = `${Math.round(Math.max(8, top))}px`;
  }
}
