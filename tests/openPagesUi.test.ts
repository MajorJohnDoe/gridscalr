// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { LANGUAGE_CHANGED_EVENT } from "../src/i18n";
import { createProject } from "../src/model/layers";
import { store } from "../src/state/store";
import {
  activeTabElement as activeTab,
  mountController,
  projectWithPages,
  resetOpenPages,
  tabElements as tabs,
  type MountedOpenPages as Mounted,
} from "./helpers/openPages";
import { pageIdFor } from "./helpers/pages";
import { dragPointer, pointerEvent, rect } from "./helpers/pointer";

const nativeMatchMedia = window.matchMedia;

afterEach(() => {
  resetOpenPages();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.matchMedia = nativeMatchMedia;
});

describe("open-pages row", () => {
  it("scrolls the row horizontally on wheel without changing the active tab or focus", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);
    const scroll = mount.querySelector<HTMLElement>(".open-pages-scroll");
    if (!scroll) throw new Error("missing scroll track");
    const activeBefore = activeTab(mount)?.dataset.pageId;
    const focusedBefore = document.activeElement;

    const vertical = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
    scroll.dispatchEvent(vertical);
    expect(vertical.defaultPrevented).toBe(true);
    expect(scroll.scrollLeft).toBe(120);

    const horizontal = new WheelEvent("wheel", { deltaX: 40, bubbles: true, cancelable: true });
    scroll.dispatchEvent(horizontal);
    expect(scroll.scrollLeft).toBe(160);

    const shifted = new WheelEvent("wheel", {
      deltaY: 60,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    scroll.dispatchEvent(shifted);
    expect(scroll.scrollLeft).toBe(220);

    const zoom = new WheelEvent("wheel", {
      deltaY: 120,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    scroll.dispatchEvent(zoom);
    expect(zoom.defaultPrevented).toBe(false);
    expect(scroll.scrollLeft).toBe(220);

    expect(activeTab(mount)?.dataset.pageId).toBe(activeBefore);
    expect(document.activeElement).toBe(focusedBefore);
    expect(store.ui.page).toBe(3);

    controller.stop();
    const afterStop = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
    scroll.dispatchEvent(afterStop);
    expect(afterStop.defaultPrevented).toBe(false);
    expect(scroll.scrollLeft).toBe(220);
  });

  it("stays hidden with no project and shows the seeded preview when one opens", () => {
    const { mount } = mountController();
    expect(mount.hidden).toBe(true);

    store.setProject(projectWithPages(3), null);
    expect(mount.hidden).toBe(false);
    expect(mount.getAttribute("role")).toBe("navigation");
    expect(mount.getAttribute("aria-label")).toBe("Open page tabs");
    expect(mount.querySelector(".open-pages-label")?.textContent).toBe("Open");
    expect(mount.querySelector(".open-pages-hint")?.textContent).toBe(
      "Click = preview · double-click = pin",
    );

    const list = mount.querySelector<HTMLElement>('[role="tablist"]');
    expect(list?.getAttribute("aria-label")).toBe("Open pages");
    expect(list?.querySelectorAll("button:not([role='tab'])")).toHaveLength(0);
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("1");
    expect(mount.querySelector(".open-page-pin")).not.toBeNull();
    expect(mount.querySelector(".open-page-tab-cell.is-preview .open-page-name")).not.toBeNull();
    expect(mount.querySelector<HTMLButtonElement>(".open-pages-overflow")?.dataset.kind).toBe(
      "overflow",
    );
    // The last tab cannot close, so it carries no close control.
    expect(mount.querySelector(".open-page-close")).toBeNull();
  });

  it("previews another page in the same tab and pins it after a double-click", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);

    store.setPage(2);
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("2");
    expect(mount.querySelector(".open-page-tab-cell.is-preview")).not.toBeNull();

    controller.pinPage(pageIdFor(2));
    expect(mount.querySelector(".open-page-pin")).toBeNull();
    expect(mount.querySelector(".open-page-tab-cell.is-preview")).toBeNull();
    expect(mount.querySelector(".open-page-close")).toBeNull();
  });

  it("shows pinned tabs plus one preview tab with its pin icon", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);

    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);

    const all = tabs(mount);
    expect(all).toHaveLength(2);
    expect(all[0].getAttribute("aria-selected")).toBe("false");
    expect(all[0].querySelector(".open-page-pin")).toBeNull();
    expect(all[0].querySelector(".open-page-numeral")?.textContent).toBe("2");
    expect(all[1].getAttribute("aria-selected")).toBe("true");
    expect(all[1].querySelector(".open-page-pin")).not.toBeNull();
    expect(all[1].querySelector(".open-page-numeral")?.textContent).toBe("3");
    expect(all[1].querySelector(".open-pages-sr-only")?.textContent).toBe("Preview tab");
    expect(all[0].querySelector(".open-pages-sr-only")).toBeNull();
    expect(
      mount
        .querySelector(`.open-page-tab-cell[data-page-id="${pageIdFor(3)}"]`)
        ?.classList.contains("is-preview"),
    ).toBe(true);
    expect(
      mount
        .querySelector(`.open-page-tab-cell[data-page-id="${pageIdFor(2)}"]`)
        ?.classList.contains("is-preview"),
    ).toBe(false);

    // Close controls are siblings of the tablist, never its children.
    expect(mount.querySelector('[role="tablist"] .open-page-close')).toBeNull();
    expect(mount.querySelectorAll(".open-page-close-layer .open-page-close")).toHaveLength(2);
    const close = mount.querySelector<HTMLElement>(".open-page-close");
    expect(close?.getAttribute("aria-label")).toBe("Close tab: Page 2");
  });

  it("keeps a hovered close visible across a row re-render", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);

    const firstTab = tabs(mount)[0];
    firstTab.dispatchEvent(new Event("pointerover", { bubbles: true }));
    const close = mount.querySelector<HTMLElement>(
      `.open-page-close[data-page-id="${pageIdFor(2)}"]`,
    );
    expect(close?.classList.contains("is-hover")).toBe(true);

    window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGED_EVENT));
    const rerendered = mount.querySelector<HTMLElement>(
      `.open-page-close[data-page-id="${pageIdFor(2)}"]`,
    );
    expect(rerendered).not.toBe(close);
    expect(rerendered?.classList.contains("is-hover")).toBe(true);
  });

  it("opens the same tab menu from a right-click on the close control", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);

    const close = mount.querySelector<HTMLElement>(
      `.open-page-close[data-page-id="${pageIdFor(2)}"]`,
    );
    expect(close).not.toBeNull();
    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 120,
      clientY: 80,
    });
    close!.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    const labels = [...document.querySelectorAll(".popover .popover-item span")].map(
      (node) => node.textContent,
    );
    expect(labels).toEqual(["Pin tab", "Move left", "Move right", "Close tab", "Close other tabs"]);
  });

  it("opens the same tab menu from the close control of the preview and active tabs", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);

    function labelsFor(pageId: string): string[] {
      const close = mount.querySelector<HTMLElement>(`.open-page-close[data-page-id="${pageId}"]`);
      expect(close).not.toBeNull();
      const event = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 80,
      });
      close!.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      const labels = [...document.querySelectorAll(".popover .popover-item span")].map(
        (node) => node.textContent,
      );
      document.querySelector(".popover")?.remove();
      return labels;
    }

    // Page 3 is the active preview; page 2 is the pinned tab made active.
    const expected = ["Pin tab", "Move left", "Move right", "Close tab", "Close other tabs"];
    expect(labelsFor(pageIdFor(3))).toEqual(expected);
    store.setPage(2);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(2));
    expect(labelsFor(pageIdFor(2))).toEqual(expected);
  });

  it("opens the overflow list from the shared popover and activates an entry", () => {
    const { mount, controller, visited } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);

    const overflow = mount.querySelector<HTMLButtonElement>(".open-pages-overflow");
    expect(overflow?.getAttribute("aria-label")).toBe("All open pages");
    overflow?.click();

    const popover = document.querySelector(".popover");
    expect(popover).not.toBeNull();
    const items = [...(popover?.querySelectorAll<HTMLElement>(".popover-item") ?? [])];
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Page 2");

    items[0].click();
    expect(visited).toContain(2);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("2");
  });

  it("closes a non-active tab without moving the page and closes the active tab onto its neighbour", () => {
    const { mount, controller, visited } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);

    controller.close(pageIdFor(2));
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("3");
    expect(visited).toHaveLength(0);

    // Page 3 is now the last tab and the active page; closing it is refused.
    controller.close(pageIdFor(3));
    expect(tabs(mount)).toHaveLength(1);

    store.setPage(1);
    controller.pinPage(pageIdFor(1));
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);
    // Tabs are now [1 pinned, 2 pinned, 3 preview]; close the active preview.
    controller.close(pageIdFor(3));
    expect(tabs(mount)).toHaveLength(2);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("2");
    expect(visited).toContain(2);
  });

  it("prunes deleted pages and hides the row for a zero-page project", () => {
    const project = projectWithPages(2);
    const { mount } = mountController();
    store.setProject(project, null);
    store.setPage(2);
    expect(tabs(mount)).toHaveLength(1);

    store.deletePage(pageIdFor(2));
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("1");

    store.setProject(createProject(), null);
    expect(mount.hidden).toBe(true);
    expect(tabs(mount)).toHaveLength(0);
  });

  it("seeds a fresh preview when the project switches", () => {
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(3);
    expect(tabs(mount)).toHaveLength(1);

    store.setProject(projectWithPages(2), null);
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.querySelector(".open-page-numeral")?.textContent).toBe("1");
  });
});

describe("open-pages drag and hover", () => {
  function threeTabs(): Mounted {
    const mounted = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    mounted.controller.pinPage(pageIdFor(2));
    store.setPage(3);
    mounted.controller.pinPage(pageIdFor(3));
    store.setPage(1);
    return mounted;
  }

  function stubRow(mount: HTMLElement): HTMLElement[] {
    const list = mount.querySelector<HTMLElement>(".open-pages-tablist");
    const scroll = mount.querySelector<HTMLElement>(".open-pages-scroll");
    if (!list || !scroll) throw new Error("missing tab row");
    list.getBoundingClientRect = () => rect(100, 0, 300, 35);
    scroll.getBoundingClientRect = () => rect(100, 0, 300, 35);
    const tabs = [...mount.querySelectorAll<HTMLElement>(".open-page-tab")];
    tabs.forEach((tab, index) => {
      tab.getBoundingClientRect = () => rect(100, index * 50, 46, 26);
    });
    return tabs;
  }

  it("reorders only the session tabs on a horizontal drag", () => {
    const { mount } = threeTabs();
    const before = mount.querySelectorAll<HTMLElement>(".open-page-tab").length;
    const pageOrder = store.project!.pages.map((page) => page.id);
    const activePage = store.ui.page;
    const tabs = stubRow(mount);
    expect(before).toBe(3);

    dragPointer({ target: tabs[0], x: 20, y: 112 }, { x: 140, y: 112 });

    const order = [...mount.querySelectorAll<HTMLElement>(".open-page-tab")].map(
      (tab) => tab.dataset.pageId,
    );
    expect(order).toEqual([pageIdFor(3), pageIdFor(1), pageIdFor(2)]);
    expect(store.ui.page).toBe(activePage);
    expect(store.project!.pages.map((page) => page.id)).toEqual(pageOrder);
    expect((document.activeElement as HTMLElement | null)?.dataset.pageId).toBe(pageIdFor(2));
    expect(document.querySelector(".open-pages-announcer")?.textContent).toBe(
      "Tab moved to position 3 of 3.",
    );
  });

  it("does not reorder for a plain click on a tab", () => {
    const { mount } = threeTabs();
    const tabs = stubRow(mount);
    const before = [...tabs].map((tab) => tab.dataset.pageId);
    tabs[0].click();
    const after = [...mount.querySelectorAll<HTMLElement>(".open-page-tab")].map(
      (tab) => tab.dataset.pageId,
    );
    expect(after).toEqual(before);
  });

  function mountPinSource(pageNumber: number): {
    source: HTMLElement;
    card: HTMLElement;
    mounted: Mounted;
  } {
    const source = document.createElement("div");
    document.body.append(source);
    const card = document.createElement("button");
    card.className = "page-card";
    card.dataset.pageId = pageIdFor(pageNumber);
    source.append(card);
    const mounted = mountController({ pinDropSource: source });
    store.setProject(projectWithPages(3), null);
    mounted.mount.getBoundingClientRect = () => rect(100, 0, 400, 35);
    return { source, card, mounted };
  }

  it("pins a page card dropped on the row and highlights the target", () => {
    const { card, mounted } = mountPinSource(2);
    card.dispatchEvent(pointerEvent("pointerdown", { clientX: 20, clientY: 300 }));
    window.dispatchEvent(pointerEvent("pointermove", { clientX: 20, clientY: 110 }));
    expect(mounted.mount.classList.contains("is-pin-target")).toBe(true);
    window.dispatchEvent(pointerEvent("pointerup", { clientX: 20, clientY: 110 }));

    expect(mounted.controller.tabInfo(pageIdFor(2)).pinned).toBe(true);
    expect(store.ui.page).toBe(2);
    expect(mounted.mount.classList.contains("is-pin-target")).toBe(false);
  });

  it("pins a pen drag using the gesture's real pointer type", () => {
    const { card, mounted } = mountPinSource(2);
    card.dispatchEvent(
      pointerEvent("pointerdown", { clientX: 20, clientY: 300, pointerType: "pen" }),
    );
    window.dispatchEvent(
      pointerEvent("pointermove", { clientX: 20, clientY: 110, pointerType: "pen" }),
    );
    window.dispatchEvent(
      pointerEvent("pointerup", { clientX: 20, clientY: 110, pointerType: "pen" }),
    );

    expect(mounted.controller.tabInfo(pageIdFor(2)).pinned).toBe(true);
  });

  it("does not pin on a plain click or a drag that stays in the Pages panel", () => {
    const { card, mounted } = mountPinSource(2);
    card.dispatchEvent(pointerEvent("pointerdown", { clientX: 20, clientY: 300 }));
    window.dispatchEvent(pointerEvent("pointerup", { clientX: 20, clientY: 300 }));
    expect(mounted.controller.tabInfo(pageIdFor(2)).pinned).toBe(false);

    card.dispatchEvent(pointerEvent("pointerdown", { clientX: 20, clientY: 300 }));
    window.dispatchEvent(pointerEvent("pointermove", { clientX: 20, clientY: 320 }));
    expect(mounted.mount.classList.contains("is-pin-target")).toBe(false);
    window.dispatchEvent(pointerEvent("pointerup", { clientX: 20, clientY: 320 }));
    expect(mounted.controller.tabInfo(pageIdFor(2)).pinned).toBe(false);
  });

  it("moves a tab left and right from the context menu", () => {
    const { mount, controller } = threeTabs();
    const ids = () =>
      [...mount.querySelectorAll<HTMLElement>(".open-page-tab")].map((tab) => tab.dataset.pageId);
    expect(ids()).toEqual([pageIdFor(2), pageIdFor(3), pageIdFor(1)]);

    controller.move(pageIdFor(2), 1);
    expect(ids()).toEqual([pageIdFor(3), pageIdFor(2), pageIdFor(1)]);
    controller.move(pageIdFor(2), -1);
    expect(ids()).toEqual([pageIdFor(2), pageIdFor(3), pageIdFor(1)]);
    expect(store.project!.pages.map((page) => page.id)).toHaveLength(3);
    expect((document.activeElement as HTMLElement | null)?.dataset.pageId).toBe(pageIdFor(2));
  });

  it("shows one lazy hover thumbnail after the delay and hides it on leave", async () => {
    vi.useFakeTimers();
    const request = vi.fn(() => Promise.resolve("data:image/png;base64,AA"));
    const { mount } = mountController({ requestThumbnail: request });
    store.setProject(projectWithPages(2), null);
    const tab = mount.querySelector<HTMLElement>(".open-page-tab");
    if (!tab) throw new Error("missing tab");
    const preview = document.querySelector<HTMLElement>(".open-page-preview");
    expect(preview?.hidden).toBe(true);

    tab.dispatchEvent(pointerEvent("pointerover", { pointerType: "mouse" }));
    await vi.advanceTimersByTimeAsync(299);
    expect(preview?.hidden).toBe(true);
    expect(request).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(preview?.hidden).toBe(false);
    expect(request).toHaveBeenCalledTimes(1);
    const image = preview?.querySelector<HTMLImageElement>(".open-page-preview-image");
    expect(image?.hidden).toBe(false);
    expect(image?.alt).toBe("");
    expect(preview?.getAttribute("aria-hidden")).toBe("true");

    tab.dispatchEvent(pointerEvent("pointerleave", { pointerType: "mouse" }));
    expect(preview?.hidden).toBe(true);
  });

  it("cancels a hover that leaves before the delay and never preloads tabs", async () => {
    vi.useFakeTimers();
    const request = vi.fn(() => Promise.resolve("data:image/png;base64,AA"));
    const { mount } = mountController({ requestThumbnail: request });
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    const tabs = [...mount.querySelectorAll<HTMLElement>(".open-page-tab")];
    tabs[0].dispatchEvent(pointerEvent("pointerover", { pointerType: "mouse" }));
    await vi.advanceTimersByTimeAsync(100);
    tabs[0].dispatchEvent(pointerEvent("pointerleave", { pointerType: "mouse" }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(request).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLElement>(".open-page-preview")?.hidden).toBe(true);
  });

  it("suppresses the hover preview for a coarse pointer, an open menu or a press", async () => {
    vi.useFakeTimers();
    const request = vi.fn(() => Promise.resolve("data:image/png;base64,AA"));
    window.matchMedia = vi.fn(() => ({
      matches: true,
      media: "(pointer: coarse)",
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    const { mount } = mountController({ requestThumbnail: request });
    store.setProject(projectWithPages(2), null);
    const tab = mount.querySelector<HTMLElement>(".open-page-tab");
    const preview = document.querySelector<HTMLElement>(".open-page-preview");
    if (!tab) throw new Error("missing tab");

    tab.dispatchEvent(pointerEvent("pointerover", { pointerType: "mouse" }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(preview?.hidden).toBe(true);
    expect(request).not.toHaveBeenCalled();

    window.matchMedia = vi.fn(() => ({
      matches: false,
      media: "(pointer: coarse)",
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    const popover = document.createElement("div");
    popover.className = "popover";
    document.body.append(popover);
    tab.dispatchEvent(pointerEvent("pointerover", { pointerType: "mouse" }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(preview?.hidden).toBe(true);
    popover.remove();

    tab.dispatchEvent(pointerEvent("pointerdown", { pointerType: "mouse" }));
    tab.dispatchEvent(pointerEvent("pointerover", { pointerType: "mouse" }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(preview?.hidden).toBe(true);
    window.dispatchEvent(pointerEvent("pointerup", { clientX: 10, clientY: 10 }));
  });
});
