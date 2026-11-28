// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { OpenPagesController } from "../src/features/openPages";
import { LANGUAGE_CHANGED_EVENT } from "../src/i18n";
import { createProject, defaultDocument } from "../src/model/layers";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

function projectWithPages(count: number): ReturnType<typeof createProject> {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", count)));
}

interface Mounted {
  mount: HTMLElement;
  controller: OpenPagesController;
  visited: number[];
}

let current: OpenPagesController | null = null;

function mountController(): Mounted {
  const mount = document.createElement("div");
  document.body.append(mount);
  const visited: number[] = [];
  const controller = new OpenPagesController({
    mount,
    goToPage: (page) => {
      visited.push(page);
      store.setPage(page);
    },
  });
  current = controller;
  controller.start();
  return { mount, controller, visited };
}

function tabs(mount: HTMLElement): HTMLElement[] {
  return [...mount.querySelectorAll<HTMLElement>('[role="tab"]')];
}

function activeTab(mount: HTMLElement): HTMLElement | undefined {
  return tabs(mount).find((tab) => tab.getAttribute("aria-selected") === "true");
}

afterEach(() => {
  current?.dispose();
  current = null;
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  store.closeProject();
  document.body.replaceChildren();
});

describe("open-pages row", () => {
  it("scrolls the row horizontally on wheel without changing the active tab or focus", () => {
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    current!.pinPage(pageIdFor(2));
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

    current?.stop();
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
