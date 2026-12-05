// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { store } from "../src/state/store";
import {
  activeTabElement as activeTab,
  mountController,
  projectWithPages,
  resetOpenPages,
  tabElements as tabs,
  type MountedOpenPages,
} from "./helpers/openPages";
import { pageIdFor } from "./helpers/pages";

function tabFor(mount: HTMLElement, pageId: string): HTMLButtonElement {
  const tab = tabs(mount).find((entry) => entry.dataset.pageId === pageId);
  if (!tab) throw new Error(`missing tab ${pageId}`);
  return tab;
}

function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function menuItem(label: string): HTMLButtonElement {
  const item = [...document.querySelectorAll<HTMLButtonElement>(".popover .popover-item")].find(
    (button) => button.querySelector("span")?.textContent === label,
  );
  if (!item) throw new Error(`missing menu item ${label}`);
  return item;
}

function menuLabels(): string[] {
  return [...document.querySelectorAll<HTMLElement>(".popover .popover-item > span")].map(
    (node) => node.textContent ?? "",
  );
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Page 1 is pinned and page 2 is the active preview. */
function pinnedPlusPreview(): MountedOpenPages {
  const mounted = mountController();
  store.setProject(projectWithPages(3), null);
  mounted.controller.pinPage(pageIdFor(1));
  store.setPage(2);
  return mounted;
}

afterEach(resetOpenPages);

/** Page 2 and 3 pinned, page 4 the active preview: tabs [2, 3, 4]. */
function threeTabs(): MountedOpenPages {
  const mounted = mountController();
  store.setProject(projectWithPages(4), null);
  store.setPage(2);
  mounted.controller.pinPage(pageIdFor(2));
  store.setPage(3);
  mounted.controller.pinPage(pageIdFor(3));
  store.setPage(4);
  return mounted;
}

function pressOnWindow(init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  window.dispatchEvent(event);
  return event;
}

describe("open-pages Ctrl+Tab switching", () => {
  it("cycles forward with Ctrl+Tab and wraps from the last tab to the first", () => {
    const { mount, visited } = threeTabs();
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(4));

    const forward = pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(forward.defaultPrevented).toBe(true);
    expect(visited).toEqual([2]);
    expect(store.ui.page).toBe(2);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(2));

    pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(3));
    expect(store.ui.page).toBe(3);
  });

  it("cycles backward with Ctrl+Shift+Tab and wraps from the first tab to the last", () => {
    const { mount } = threeTabs();
    pressOnWindow({ key: "Tab", ctrlKey: true, shiftKey: true });
    expect(store.ui.page).toBe(3);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(3));

    pressOnWindow({ key: "Tab", ctrlKey: true, shiftKey: true });
    expect(store.ui.page).toBe(2);
    pressOnWindow({ key: "Tab", ctrlKey: true, shiftKey: true });
    expect(store.ui.page).toBe(4);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(4));
  });

  it("leaves the active page alone when only one tab exists", () => {
    const { mount, visited } = mountController();
    store.setProject(projectWithPages(3), null);
    const before = store.ui.page;

    const event = pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(store.ui.page).toBe(before);
    expect(visited).toEqual([]);
    expect(tabs(mount)).toHaveLength(1);
  });

  it("pauses the chord only while focus is inside a non-modal dialog", () => {
    const { mount, controller } = threeTabs();
    const dialog = document.createElement("div");
    dialog.className = "dialog-layer";
    const inside = document.createElement("button");
    dialog.append(inside);
    document.body.append(dialog);
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();

    // ADR 0017: an open non-modal dialog does not own the keyboard. With focus
    // on the drawing, Ctrl+Tab still cycles the tabs.
    const onCanvas = pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(onCanvas.defaultPrevented).toBe(true);
    expect(store.ui.page).toBe(2);

    inside.focus();
    const inDialog = pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(inDialog.defaultPrevented).toBe(false);
    expect(store.ui.page).toBe(2);

    dialog.remove();
    // The Help image lightbox is aria-modal but is not a .dialog-layer.
    const lightbox = document.createElement("div");
    lightbox.className = "help-lightbox";
    lightbox.setAttribute("aria-modal", "true");
    document.body.append(lightbox);
    outside.focus();
    const inLightbox = pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(inLightbox.defaultPrevented).toBe(false);
    expect(store.ui.page).toBe(2);
    lightbox.remove();

    controller.stop();
    const afterStop = pressOnWindow({ key: "Tab", ctrlKey: true });
    expect(afterStop.defaultPrevented).toBe(false);
    expect(tabs(mount)).toHaveLength(3);
    expect(store.ui.page).toBe(2);
  });
});

describe("open-pages keyboard and focus", () => {
  it("keeps exactly one tab in the tab order and moves with the arrow keys", () => {
    const { mount } = pinnedPlusPreview();
    const initial = tabs(mount);
    expect(initial.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    expect(initial.filter((tab) => tab.tabIndex === 0)[0].dataset.pageId).toBe(pageIdFor(2));

    press(tabFor(mount, pageIdFor(2)), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(1)));
    expect(tabFor(mount, pageIdFor(1)).tabIndex).toBe(0);
    expect(tabFor(mount, pageIdFor(2)).tabIndex).toBe(-1);

    // Wrapping keeps both ends reachable without a disabled dead end.
    press(tabFor(mount, pageIdFor(1)), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(2)));
    expect(tabFor(mount, pageIdFor(2)).tabIndex).toBe(0);
  });

  it("activates the focused tab with Enter and Space", () => {
    const { mount, visited } = pinnedPlusPreview();
    const pinned = tabFor(mount, pageIdFor(1));
    pinned.focus();

    press(pinned, { key: "Enter" });
    expect(visited).toContain(1);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(1));
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(1)));

    tabFor(mount, pageIdFor(2)).focus();
    press(tabFor(mount, pageIdFor(2)), { key: " " });
    expect(visited).toContain(2);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(2));
  });

  it("closes the focused tab with Delete or Backspace and keeps focus visible", () => {
    const { mount, visited } = pinnedPlusPreview();
    const preview = tabFor(mount, pageIdFor(2));
    preview.focus();

    press(preview, { key: "Delete" });
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(1));
    expect(visited).toContain(1);
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(1)));
    expect(document.activeElement?.getAttribute("role")).toBe("tab");

    // The last tab cannot close; Backspace is suppressed rather than inert.
    const lastTab = tabFor(mount, pageIdFor(1));
    const backspace = press(lastTab, { key: "Backspace" });
    expect(backspace.defaultPrevented).toBe(true);
    expect(tabs(mount)).toHaveLength(1);
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(1)));
  });

  it("closes with Backspace on a closable tab and claims Delete on the last tab", () => {
    const { mount } = pinnedPlusPreview();
    const preview = tabFor(mount, pageIdFor(2));
    preview.focus();
    const backspace = press(preview, { key: "Backspace" });
    expect(backspace.defaultPrevented).toBe(true);
    expect(tabs(mount)).toHaveLength(1);
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(1));

    const last = tabFor(mount, pageIdFor(1));
    const remove = press(last, { key: "Delete" });
    expect(remove.defaultPrevented).toBe(true);
    expect(tabs(mount)).toHaveLength(1);
    expect(document.activeElement).toBe(last);
  });

  it("opens the tab menu with Shift+F10 and the ContextMenu key", async () => {
    const { mount } = pinnedPlusPreview();
    const pinned = tabFor(mount, pageIdFor(1));
    pinned.focus();

    press(pinned, { key: "F10", shiftKey: true });
    expect(document.querySelector(".popover")).not.toBeNull();
    expect(menuLabels()).toEqual([
      "Pin tab",
      "Move left",
      "Move right",
      "Close tab",
      "Close other tabs",
    ]);
    // Pin is disabled on a pinned tab and Move left on the first tab, so Move
    // right is the first enabled item.
    expect((document.activeElement as HTMLElement).textContent).toContain("Move right");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flush();
    expect(document.querySelector(".popover")).toBeNull();
    expect(document.activeElement).toBe(pinned);

    press(pinned, { key: "ContextMenu" });
    expect(document.querySelector(".popover")).not.toBeNull();
  });

  it("opens the menu from a right-click and applies Pin and Close others", async () => {
    const { mount } = pinnedPlusPreview();
    const preview = tabFor(mount, pageIdFor(2));
    preview.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }),
    );
    expect(menuLabels()).toEqual([
      "Pin tab",
      "Move left",
      "Move right",
      "Close tab",
      "Close other tabs",
    ]);
    expect(menuItem("Pin tab").disabled).toBe(false);

    menuItem("Pin tab").click();
    expect(activeTab(mount)?.dataset.pageId).toBe(pageIdFor(2));
    expect(mount.querySelector(".open-page-pin")).toBeNull();
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(2)));

    tabFor(mount, pageIdFor(2)).dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }),
    );
    menuItem("Close other tabs").click();
    expect(tabs(mount)).toHaveLength(1);
    expect(tabs(mount)[0].dataset.pageId).toBe(pageIdFor(2));
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(2)));
    // Close others removes tabs only; the project keeps all three pages.
    expect(store.project?.pages).toHaveLength(3);
  });

  it("restores focus to the surviving tab after a menu close", () => {
    const { mount } = pinnedPlusPreview();
    tabFor(mount, pageIdFor(2)).dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }),
    );
    menuItem("Close tab").click();
    expect(tabs(mount)).toHaveLength(1);
    expect(document.activeElement).toBe(tabFor(mount, pageIdFor(1)));
  });
});
