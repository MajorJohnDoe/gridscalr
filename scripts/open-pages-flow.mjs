import assert from "node:assert/strict";
import { launchBrowser, openDemoProject, startVite, waitForToastsGone } from "./ui-harness.mjs";

const port = Number(process.env.GRIDSCALR_TABS_PORT ?? 1420);
const pageErrors = [];
function tabIds(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".open-page-tab-cell")].map((cell) => cell.dataset.pageId),
  );
}
function tabLabels(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".open-page-tab-cell")].map(
      (cell) => cell.querySelector(".open-page-name")?.textContent ?? "",
    ),
  );
}
function activeTabId(page) {
  return page.evaluate(
    () => document.querySelector(".open-page-tab-cell.is-active")?.dataset.pageId ?? null,
  );
}
async function waitForTabs(page, count) {
  await page.waitForFunction(
    (expected) => document.querySelectorAll(".open-page-tab-cell").length === expected,
    count,
  );
}
async function waitForPage(page, number) {
  await page.waitForFunction(
    (expected) => document.querySelector(".page-input")?.value === String(expected),
    number,
  );
}
/** Clicks the page thumbnail twice inside the 600 ms pin window. */
async function quickPin(page, pageNumber) {
  const card = page.locator(`.page-card[data-page="${pageNumber}"]`);
  await card.waitFor();
  const box = await card.boundingBox();
  assert.ok(box, `page ${pageNumber} should have a card`);
  const x = box.x + Math.min(24, box.width / 3);
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x, y);
}
async function openTabMenuByRightClick(page, pageId) {
  await page.locator(`.open-page-tab[data-page-id="${pageId}"]`).click({ button: "right" });
  await page.locator(".popover").waitFor();
  // Give a native contextmenu plus the key handler a chance to double-open.
  await page.waitForTimeout(80);
}
async function menuState(page) {
  return page.evaluate(() => {
    const popover = document.querySelector(".popover");
    if (!popover) return [];
    return [...popover.querySelectorAll(".popover-item")].map((item) => ({
      label: item.querySelector("span")?.textContent ?? "",
      disabled: item.disabled,
    }));
  });
}
async function clickMenuItem(page, label) {
  await page.locator(".popover .popover-item").filter({ hasText: label }).click();
  await page.waitForFunction(() => !document.querySelector(".popover"));
}
async function closeMenu(page) {
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".popover"));
}
async function closeTab(page, pageId) {
  await page.locator(`.open-page-tab-cell[data-page-id="${pageId}"]`).hover();
  await page.locator(`.open-page-close[data-page-id="${pageId}"]`).click();
}
async function focusedTab(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || active.getAttribute("role") !== "tab") return null;
    const style = getComputedStyle(active);
    return {
      pageId: active.dataset.pageId,
      focusVisible: active.matches(":focus-visible"),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    };
  });
}
async function displayPageFor(page, pageId) {
  return page.evaluate((id) => {
    const project = window.__gridscalr.store.project;
    return project.pages.findIndex((entry) => entry.id === id) + 1;
  }, pageId);
}
const menuLabels = ["Pin tab", "Close tab", "Close other tabs"];
let browser, vite;
try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await openDemoProject(page, { base: vite.base });
  await waitForToastsGone(page);
  assert.equal(await page.locator(".page-card").count(), 4, "the demo should have four pages");
  const pageIds = await page.evaluate(() =>
    window.__gridscalr.store.project.pages.map((entry) => entry.id),
  );
  const [page1, page2, page3, page4] = pageIds;

  // A project opens with one preview tab for the current page and no page count.
  const row = page.locator(".open-pages-row");
  await row.waitFor({ state: "visible" });
  await waitForTabs(page, 1);
  assert.deepEqual(await tabIds(page), [page1], "the project should seed page 1");
  assert.equal(await activeTabId(page), page1, "the seeded tab should be active");
  assert.equal(
    await page.locator(".open-page-tab-cell.is-preview").count(),
    1,
    "the seeded tab should be the preview",
  );
  assert.equal(
    await page.locator(".open-page-numeral").first().textContent(),
    "1",
    "the seeded tab should show page 1",
  );
  assert.equal(await page.locator(".open-page-close").count(), 0, "the last tab cannot close");
  assert.doesNotMatch(
    await row.innerText(),
    /\d+\s*\/\s*\d+/,
    "the row should not show a page count",
  );
  // Clicking a page card replaces the single preview tab.
  await page.locator('.page-card[data-page="2"]').click();
  await waitForPage(page, 2);
  await waitForTabs(page, 1);
  assert.equal(await activeTabId(page), page2);
  assert.equal(
    await page.locator(".open-page-tab-cell.is-preview").count(),
    1,
    "the preview should still be one tab",
  );
  assert.equal(await page.locator(".open-page-numeral").first().textContent(), "2");
  // A quick second click on the card body pins the page. Opening page 3 then
  // leaves one pinned tab plus one preview.
  await quickPin(page, 2);
  await page.waitForFunction(
    () => document.querySelectorAll(".open-page-tab-cell.is-preview").length === 0,
  );
  assert.equal(await page.locator(".open-page-pin").count(), 0, "pinning clears the pin icon");
  await page.locator('.page-card[data-page="3"]').click();
  await waitForPage(page, 3);
  await waitForTabs(page, 2);
  assert.deepEqual(await tabIds(page), [page2, page3]);
  assert.equal(await activeTabId(page), page3);
  assert.equal(
    await page.locator(`.open-page-tab-cell[data-page-id="${page2}"].is-preview`).count(),
    0,
  );
  assert.equal(
    await page.locator(`.open-page-tab-cell[data-page-id="${page3}"].is-preview`).count(),
    1,
  );
  assert.equal(
    await page.locator(`.open-page-tab-cell[data-page-id="${page3}"] .open-page-pin`).count(),
    1,
  );
  // Right-click menu: item set, one menu, and the disabled state of the no-ops.
  await openTabMenuByRightClick(page, page2);
  assert.equal(await page.locator(".popover").count(), 1, "one tab menu should open");
  let items = await menuState(page);
  assert.deepEqual(
    items.map((item) => item.label),
    menuLabels,
  );
  assert.deepEqual(
    items.map((item) => item.disabled),
    [true, false, false],
    "a pinned tab disables Pin and enables the rest",
  );
  await closeMenu(page);
  await page.locator(`.open-page-tab[data-page-id="${page2}"]`).focus();
  await page.keyboard.press("Shift+F10");
  await page.locator(".popover").waitFor();
  await page.waitForTimeout(80);
  assert.equal(await page.locator(".popover").count(), 1, "Shift+F10 should open exactly one menu");
  items = await menuState(page);
  assert.deepEqual(
    items.map((item) => item.label),
    menuLabels,
  );
  await closeMenu(page);
  assert.equal(
    await page.evaluate(() => document.activeElement?.dataset.pageId),
    page2,
    "closing the tab menu should return focus to the tab",
  );
  await openTabMenuByRightClick(page, page3);
  items = await menuState(page);
  assert.deepEqual(
    items.map((item) => item.disabled),
    [false, false, false],
    "the preview tab enables Pin, Close and Close others",
  );
  await closeMenu(page);

  // Close others keeps only the target and never touches the project pages.
  await openTabMenuByRightClick(page, page2);
  await clickMenuItem(page, "Close other tabs");
  await waitForTabs(page, 1);
  assert.deepEqual(await tabIds(page), [page2]);
  assert.equal(await activeTabId(page), page2);
  await waitForPage(page, 2);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.project.pages.length),
    4,
    "Close others must not delete pages",
  );

  // Close a non-active tab: the page and the remaining tab stay put.
  await page.locator('.page-card[data-page="3"]').click();
  await waitForTabs(page, 2);
  await waitForPage(page, 3);
  await closeTab(page, page2);
  await waitForTabs(page, 1);
  assert.deepEqual(await tabIds(page), [page3]);
  assert.equal(await activeTabId(page), page3);
  await waitForPage(page, 3);

  // The last tab cannot close, even with Delete.
  assert.equal(await page.locator(".open-page-close").count(), 0);
  await page.locator(`.open-page-tab[data-page-id="${page3}"]`).focus();
  await page.keyboard.press("Delete");
  await page.waitForTimeout(80);
  assert.equal(await page.locator(".open-page-tab-cell").count(), 1);

  // Closing the active tab activates its nearest neighbour.
  await quickPin(page, 3);
  await page.waitForFunction(
    () => document.querySelectorAll(".open-page-tab-cell.is-preview").length === 0,
  );
  await page.locator('.page-card[data-page="2"]').click();
  await waitForTabs(page, 2);
  await waitForPage(page, 2);
  assert.deepEqual(await tabIds(page), [page3, page2]);
  await closeTab(page, page2);
  await waitForTabs(page, 1);
  assert.deepEqual(await tabIds(page), [page3]);
  assert.equal(await activeTabId(page), page3);
  await waitForPage(page, 3);

  // Keyboard: one roving tab stop, arrow focus, Enter/Space activation,
  // Delete/Backspace close and a visible focus ring.
  await page.locator('.page-card[data-page="1"]').click();
  await waitForTabs(page, 2);
  await waitForPage(page, 1);
  assert.deepEqual(await tabIds(page), [page3, page1]);
  const tabStops = await page.evaluate(
    () => [...document.querySelectorAll('[role="tab"]')].filter((tab) => tab.tabIndex === 0).length,
  );
  assert.equal(tabStops, 1, "exactly one tab should be in the tab order");

  await page.locator(`.open-page-tab[data-page-id="${page1}"]`).focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.pageId), page3);
  assert.equal(
    await page.locator(`.open-page-tab[data-page-id="${page3}"]`).evaluate((tab) => tab.tabIndex),
    0,
    "the focused tab should own the roving tabindex",
  );
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.pageId), page1);

  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await waitForPage(page, 3);
  assert.equal(await activeTabId(page), page3, "Enter should activate the focused tab");
  let focus = await focusedTab(page);
  assert.equal(focus?.pageId, page3);
  assert.equal(focus?.focusVisible, true, "keyboard focus should stay visible");
  assert.equal(focus?.outlineStyle, "solid");
  assert.equal(focus?.outlineWidth, "2px");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press(" ");
  await waitForPage(page, 1);
  assert.equal(await activeTabId(page), page1, "Space should activate the focused tab");

  await page.locator(`.open-page-tab[data-page-id="${page1}"]`).focus();
  await page.keyboard.press("Delete");
  await waitForTabs(page, 1);
  assert.deepEqual(await tabIds(page), [page3]);
  assert.equal(await activeTabId(page), page3);
  await waitForPage(page, 3);
  focus = await focusedTab(page);
  assert.equal(focus?.pageId, page3, "focus should remain on a visible tab after Delete");

  await page.locator('.page-card[data-page="2"]').click();
  await waitForTabs(page, 2);
  await waitForPage(page, 2);
  await page.locator(`.open-page-tab[data-page-id="${page2}"]`).focus();
  await page.keyboard.press("Backspace");
  await waitForTabs(page, 1);
  assert.deepEqual(await tabIds(page), [page3]);
  assert.equal(await activeTabId(page), page3);

  // Rename updates the tab label without moving the tab. Wait out the
  // page-card pin window: this click on page 2 must preview, not pin it.
  await page.waitForTimeout(700);
  await page.locator('.page-card[data-page="2"]').click();
  await waitForTabs(page, 2);
  await waitForPage(page, 2);
  // Ctrl+Tab and Ctrl+Shift+Tab cycle the open tabs with wrap-around and leave
  // the canvas view alone.
  const viewBeforeCycle = await page.evaluate(() => ({
    zoom: window.__gridscalr.store.ui.zoom,
    panX: window.__gridscalr.store.ui.panX,
    panY: window.__gridscalr.store.ui.panY,
  }));
  await page.keyboard.press("Control+Tab");
  await waitForPage(page, await displayPageFor(page, page3));
  assert.equal(await activeTabId(page), page3, "Ctrl+Tab should go to the next tab");
  await page.keyboard.press("Control+Tab");
  await waitForPage(page, await displayPageFor(page, page2));
  assert.equal(await activeTabId(page), page2, "Ctrl+Tab should wrap from the last tab");
  await page.keyboard.press("Control+Shift+Tab");
  await waitForPage(page, await displayPageFor(page, page3));
  assert.equal(await activeTabId(page), page3, "Ctrl+Shift+Tab should go to the previous tab");
  await page.keyboard.press("Control+Shift+Tab");
  await waitForPage(page, await displayPageFor(page, page2));
  assert.equal(await activeTabId(page), page2, "Ctrl+Shift+Tab should wrap from the first tab");
  assert.deepEqual(
    await page.evaluate(() => ({
      zoom: window.__gridscalr.store.ui.zoom,
      panX: window.__gridscalr.store.ui.panX,
      panY: window.__gridscalr.store.ui.panY,
    })),
    viewBeforeCycle,
    "tab switching must not zoom or pan the canvas",
  );

  const beforeRename = await tabIds(page);
  await page.locator('.page-card[data-page="2"]').click({ button: "right" });
  await page.locator(".popover").waitFor();
  await page.locator(".popover .popover-item").filter({ hasText: "Rename page…" }).click();
  const renameDialog = page.getByRole("dialog", { name: "Rename page" });
  await renameDialog.waitFor();
  await renameDialog.getByRole("textbox").fill("Renamed mezzanine");
  await renameDialog.getByRole("button", { name: "Apply" }).click();
  await renameDialog.waitFor({ state: "detached" });
  await page.waitForFunction(
    () =>
      document.querySelector('.page-card[data-page="2"] .page-title')?.textContent ===
      "Renamed mezzanine",
  );
  assert.deepEqual(await tabIds(page), beforeRename, "rename should not move the tab");
  assert.deepEqual(await tabLabels(page), ["Site plan", "Renamed mezzanine"]);
  assert.equal(await activeTabId(page), page2);
  // Page reorder changes display numbers only; tab order is unchanged.
  const beforeReorder = await tabIds(page);
  const labelsBeforeReorder = await tabLabels(page);
  await page.evaluate((id) => window.__gridscalr.store.reorderPage(id, 3), page3);
  await page.waitForFunction((id) => window.__gridscalr.store.project.pages[3].id === id, page3);
  assert.deepEqual(await tabIds(page), beforeReorder, "page reorder must not reorder tabs");
  assert.deepEqual(await tabLabels(page), labelsBeforeReorder);
  assert.equal(await activeTabId(page), page2);
  // Delete a page that has a tab: its tab is pruned, the other tabs survive
  // and the active tab moves to the nearest neighbour.
  const page4Display = await displayPageFor(page, page4);
  await page.locator(`.page-card[data-page="${page4Display}"]`).click();
  await waitForPage(page, page4Display);
  await waitForTabs(page, 2);
  await quickPin(page, page4Display);
  await page.waitForFunction(
    () => document.querySelectorAll(".open-page-tab-cell.is-preview").length === 0,
  );
  const page2Display = await displayPageFor(page, page2);
  await page.locator(`.page-card[data-page="${page2Display}"]`).click();
  await waitForTabs(page, 3);
  assert.deepEqual(await tabIds(page), [page3, page4, page2]);
  await page.locator(`.page-card[data-page="${page2Display}"]`).click({ button: "right" });
  await page.locator(".popover").waitFor();
  await page.locator(".popover .popover-item").filter({ hasText: "Delete page…" }).click();
  const deleteDialog = page.getByRole("dialog", { name: "Delete page" });
  await deleteDialog.waitFor();
  await deleteDialog.getByRole("button", { name: "Delete page", exact: true }).click();
  await deleteDialog.waitFor({ state: "detached" });
  await waitForToastsGone(page);
  await waitForTabs(page, 2);
  assert.deepEqual(await tabIds(page), [page3, page4], "only the deleted page's tab is pruned");
  assert.equal(await activeTabId(page), page4, "the nearest neighbour becomes active");
  await waitForPage(page, await displayPageFor(page, page4));
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.project.pages.length),
    3,
    "the project keeps the pages that were not deleted",
  );

  // Wheel over the row scrolls the tabs sideways, never the canvas, and does
  // not change the active or focused tab. A narrow window forces an overflow.
  await page.setViewportSize({ width: 420, height: 760 });
  await page.waitForFunction(() => {
    const scroll = document.querySelector(".open-pages-scroll");
    return scroll && scroll.scrollWidth > scroll.clientWidth;
  });
  const rowBox = await page.locator(".open-pages-scroll").boundingBox();
  assert.ok(rowBox, "the open-pages scroll track should have a box");
  await page.mouse.move(rowBox.x + 20, rowBox.y + rowBox.height / 2);
  const wheelBefore = await page.evaluate(() => ({
    page: window.__gridscalr.store.ui.page,
    zoom: window.__gridscalr.store.ui.zoom,
    panX: window.__gridscalr.store.ui.panX,
    panY: window.__gridscalr.store.ui.panY,
    active: document.querySelector(".open-page-tab-cell.is-active")?.dataset.pageId ?? null,
    focused: document.activeElement?.dataset.pageId ?? null,
  }));
  const scrollLeftStart = await page.evaluate(
    () => document.querySelector(".open-pages-scroll").scrollLeft,
  );
  await page.mouse.wheel(0, 180);
  await page.waitForFunction(
    (start) => document.querySelector(".open-pages-scroll").scrollLeft > start,
    scrollLeftStart,
  );
  assert.ok(
    (await page.evaluate(() => document.querySelector(".open-pages-scroll").scrollLeft)) > 0,
    "a vertical wheel should scroll the row sideways",
  );
  // A horizontal wheel scrolls directly.
  await page.evaluate(() => {
    document.querySelector(".open-pages-scroll").scrollLeft = 0;
  });
  await page.mouse.wheel(120, 0);
  await page.waitForFunction(() => document.querySelector(".open-pages-scroll").scrollLeft > 0);
  const afterHorizontal = await page.evaluate(
    () => document.querySelector(".open-pages-scroll").scrollLeft,
  );
  assert.ok(afterHorizontal > 0, "a horizontal wheel should scroll the row");
  // Shift turns the vertical wheel horizontal too.
  const shifted = await page.evaluate(() => {
    const scroll = document.querySelector(".open-pages-scroll");
    scroll.scrollLeft = 0;
    const event = new WheelEvent("wheel", {
      deltaY: 120,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    scroll.dispatchEvent(event);
    return { prevented: event.defaultPrevented, scrollLeft: scroll.scrollLeft };
  });
  assert.ok(shifted.prevented, "the row should claim a Shift+wheel gesture");
  assert.ok(shifted.scrollLeft > 0, "Shift+wheel should scroll the row sideways");
  assert.deepEqual(
    await page.evaluate(() => ({
      page: window.__gridscalr.store.ui.page,
      zoom: window.__gridscalr.store.ui.zoom,
      panX: window.__gridscalr.store.ui.panX,
      panY: window.__gridscalr.store.ui.panY,
      active: document.querySelector(".open-page-tab-cell.is-active")?.dataset.pageId ?? null,
      focused: document.activeElement?.dataset.pageId ?? null,
    })),
    wheelBefore,
    "the wheel must not change the page, the canvas view, the active tab or focus",
  );

  // The active tab stays in view when Ctrl+Tab changes it at the far end.
  await page.evaluate(() => {
    const scroll = document.querySelector(".open-pages-scroll");
    scroll.scrollLeft = scroll.scrollWidth;
  });
  await page.keyboard.press("Control+Shift+Tab");
  await page.waitForFunction(() => {
    const scroll = document.querySelector(".open-pages-scroll");
    const cell = document.querySelector(".open-page-tab-cell.is-active");
    if (!scroll || !cell) return false;
    const left = cell.offsetLeft - scroll.scrollLeft;
    return left >= 0 && left + cell.offsetWidth <= scroll.clientWidth + 1;
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  // A zero-page project shows no row and no tabs.
  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: "New project…" }).click();
  const newProject = page.getByRole("dialog", { name: "New project" });
  await newProject.waitFor();
  await newProject.getByRole("radio", { name: /Blank project/ }).check();
  await newProject.getByRole("button", { name: "Create project" }).click();
  await newProject.waitFor({ state: "detached" });
  const unsaved = page.getByRole("dialog", { name: "Unsaved changes" });
  const unsavedOpened = await unsaved
    .waitFor({ state: "visible", timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (unsavedOpened) {
    await unsaved.getByRole("button", { name: "Discard changes" }).click();
    await unsaved.waitFor({ state: "detached" });
  }
  await page.locator(".page-list-empty").waitFor();
  await page.waitForFunction(() => document.querySelector(".open-pages-row")?.hidden === true);
  assert.equal(await page.locator(".open-pages-row").isVisible(), false);
  assert.equal(await page.locator(".open-page-tab-cell").count(), 0);

  assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
  console.log(
    "Open-pages flow passed: preview, pin, menus, close, keyboard, Ctrl+Tab, wheel, rename, reorder, delete and zero pages.",
  );
} finally {
  await browser?.close();
  await vite?.stop();
}
