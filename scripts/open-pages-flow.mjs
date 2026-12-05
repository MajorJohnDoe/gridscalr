import assert from "node:assert/strict";
import {
  launchBrowser,
  openDemoProject,
  pinPageCard,
  startVite,
  waitForToastsGone,
} from "./ui-harness.mjs";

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
/**
 * Lets queued DOM work settle for two animation frames. This replaces a fixed
 * sleep when a test asserts that no second menu or render appeared.
 */
async function settleFrames(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)));
      }),
  );
}
/**
 * Waits out the hover delay and asserts the preview stayed hidden. A fixed
 * sleep would pass even if a preview appeared during it; this condition wait
 * fails on the first visible preview instead.
 */
async function assertNoPreview(page, delayMs, message) {
  const started = Date.now();
  await page.waitForFunction(
    ({ started, delayMs }) => {
      if (Date.now() - started < delayMs) return false;
      const preview = document.querySelector(".open-page-preview");
      return !preview || preview.hidden;
    },
    { started, delayMs },
    { timeout: delayMs + 3000, polling: 100 },
  );
  assert.equal(await page.locator(".open-page-preview:not([hidden])").count(), 0, message);
}
/**
 * A Shift-click first breaks the quick second-click pin pair, then a plain
 * click previews the page, so the result never depends on elapsed time.
 */
async function previewCard(page, pageNumber) {
  const card = page.locator(`.page-card[data-page="${pageNumber}"]`);
  await card.waitFor();
  await card.click({ modifiers: ["Shift"] });
  await card.click();
}
async function openTabMenuByRightClick(page, pageId) {
  await page.locator(`.open-page-tab[data-page-id="${pageId}"]`).click({ button: "right" });
  await page.locator(".popover").waitFor();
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
/** A real primary-button drag: press, travel in steps, release. */
async function dragPointer(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let step = 1; step <= 6; step += 1) {
    const t = step / 6;
    await page.mouse.move(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
  }
  await page.mouse.up();
}
async function boxCenter(locator) {
  const box = await locator.boundingBox();
  assert.ok(box, "the dragged element should have a box");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}
const menuLabels = ["Pin tab", "Move left", "Move right", "Close tab", "Close other tabs"];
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
  await pinPageCard(page, 2);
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
    [true, true, false, false, false],
    "a pinned first tab disables Pin and Move left",
  );
  await closeMenu(page);
  await page.locator(`.open-page-tab[data-page-id="${page2}"]`).focus();
  await page.keyboard.press("Shift+F10");
  await page.locator(".popover").waitFor();
  await settleFrames(page);
  assert.equal(await page.locator(".popover").count(), 1, "Shift+F10 should open exactly one menu");
  items = await menuState(page);
  assert.deepEqual(
    items.map((item) => item.label),
    menuLabels,
  );
  await closeMenu(page);
  await page.waitForFunction((id) => document.activeElement?.dataset.pageId === id, page2);
  await openTabMenuByRightClick(page, page3);
  items = await menuState(page);
  assert.deepEqual(
    items.map((item) => item.disabled),
    [false, false, true, false, false],
    "the last preview tab enables Pin and Move left but not Move right",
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
  await settleFrames(page);
  assert.equal(await page.locator(".open-page-tab-cell").count(), 1);

  // Closing the active tab activates its nearest neighbour.
  await pinPageCard(page, 3);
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

  // Rename updates the tab label without moving the tab. A modified click
  // clears the pin gesture, so this click on page 2 always previews.
  await previewCard(page, 2);
  await waitForTabs(page, 2);
  await waitForPage(page, 2);
  // Ctrl+Tab and Ctrl+Shift+Tab cycle the open tabs with wrap-around and leave
  // the canvas view alone beyond the page's normal fit. The demo pages share a
  // size and the view is already fit, so the exact comparison is a same-size
  // smoke check, not a general no-refit guarantee.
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
    "tab switching must not zoom or pan beyond the page's normal fit",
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
  await pinPageCard(page, page4Display);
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
  // Shift turns the vertical wheel horizontal too. This is a real Shift+wheel
  // gesture, not a synthetic WheelEvent, so the browser's modifier and delta
  // conversion is part of what the flow exercises.
  await page.evaluate(() => {
    document.querySelector(".open-pages-scroll").scrollLeft = 0;
  });
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 120);
  await page.keyboard.up("Shift");
  await page.waitForFunction(() => document.querySelector(".open-pages-scroll").scrollLeft > 0);
  assert.ok(
    (await page.evaluate(() => document.querySelector(".open-pages-scroll").scrollLeft)) > 0,
    "Shift+wheel should scroll the row sideways",
  );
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

  // Hover preview: lazy after the delay, one tab only, hidden on leave.
  await page.mouse.move(4, 4);
  const hoverTab = page.locator(`.open-page-tab[data-page-id="${page3}"]`);
  const hoverBox = await boxCenter(hoverTab);
  await page.mouse.move(hoverBox.x, hoverBox.y);
  await assertNoPreview(page, 150, "the hover preview must wait for the delay");
  await page.locator(".open-page-preview:not([hidden])").waitFor({ timeout: 4000 });
  assert.equal(
    await page.locator(".open-page-preview img[src]").count(),
    1,
    "the hover preview should show one thumbnail",
  );
  assert.equal(
    await page.evaluate(() =>
      document.querySelector(".open-page-preview")?.getAttribute("aria-hidden"),
    ),
    "true",
    "the preview is decorative and must not add an accessible name",
  );
  await page.mouse.move(4, 4);
  await page.waitForFunction(() => document.querySelector(".open-page-preview")?.hidden === true);

  // The tab menu suppresses the preview even when the pointer leaves and
  // comes back to a tab while the menu is open.
  await openTabMenuByRightClick(page, page3);
  await page.mouse.move(4, 4);
  await page.mouse.move(hoverBox.x, hoverBox.y);
  await assertNoPreview(page, 500, "an open tab menu suppresses the hover preview");
  await closeMenu(page);

  // A real pointer drag reorders the session tabs only. The preview stays off
  // while the tab is held, then the drop line and the order follow the pointer.
  const orderBeforeDrag = await tabIds(page);
  const pageOrderBeforeDrag = await page.evaluate(() =>
    window.__gridscalr.store.project.pages.map((entry) => entry.id),
  );
  const activeBeforeDrag = await activeTabId(page);
  const pageNumberBeforeDrag = await page.evaluate(() => window.__gridscalr.store.ui.page);
  const firstTab = await boxCenter(
    page.locator(`.open-page-tab[data-page-id="${orderBeforeDrag[0]}"]`),
  );
  const lastTab = await boxCenter(
    page.locator(`.open-page-tab[data-page-id="${orderBeforeDrag[1]}"]`),
  );
  await page.mouse.move(firstTab.x, firstTab.y);
  await page.mouse.down();
  await page.mouse.move(lastTab.x, lastTab.y, { steps: 6 });
  await assertNoPreview(page, 500, "a held tab suppresses the hover preview");
  await page.mouse.up();
  await page.waitForFunction(
    (first) => document.querySelector(".open-page-tab")?.dataset.pageId !== first,
    orderBeforeDrag[0],
  );
  assert.deepEqual(await tabIds(page), [orderBeforeDrag[1], orderBeforeDrag[0]]);
  assert.equal(await activeTabId(page), activeBeforeDrag, "a tab drag never changes the page");
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.page),
    pageNumberBeforeDrag,
    "a tab drag never navigates",
  );
  assert.deepEqual(
    await page.evaluate(() => window.__gridscalr.store.project.pages.map((entry) => entry.id)),
    pageOrderBeforeDrag,
    "a tab drag never reorders project pages",
  );

  // Keyboard move: the tab menu is the complete non-pointer route.
  const keyboardTab = page.locator(`.open-page-tab[data-page-id="${orderBeforeDrag[0]}"]`);
  await keyboardTab.focus();
  await page.keyboard.press("Shift+F10");
  await page.locator(".popover").waitFor();
  assert.deepEqual(
    (await menuState(page)).map((item) => item.label),
    menuLabels,
    "the tab menu should offer Move left and Move right",
  );
  await clickMenuItem(page, "Move left");
  await page.waitForFunction(
    (first) => document.querySelector(".open-page-tab")?.dataset.pageId === first,
    orderBeforeDrag[0],
  );
  assert.deepEqual(await tabIds(page), orderBeforeDrag, "Move left restores the prior order");
  assert.equal(await activeTabId(page), activeBeforeDrag);
  assert.deepEqual(
    await page.evaluate(() => window.__gridscalr.store.project.pages.map((entry) => entry.id)),
    pageOrderBeforeDrag,
    "Move left never reorders project pages",
  );

  // A plain card click still previews; dragging the same card to the row pins
  // that preview tab in place.
  const page1Display = await displayPageFor(page, page1);
  const page1Card = page.locator(`.page-card[data-page="${page1Display}"]`);
  await page1Card.click();
  await waitForPage(page, page1Display);
  await waitForTabs(page, 3);
  assert.equal(
    await page.locator(`.open-page-tab-cell[data-page-id="${page1}"].is-preview`).count(),
    1,
    "a plain card click still opens the page as a preview",
  );
  const pagesBeforePin = await page.evaluate(() =>
    window.__gridscalr.store.project.pages.map((entry) => entry.id),
  );
  const cardCenter = await boxCenter(page1Card);
  const rowCenter = await boxCenter(page.locator(".open-pages-row"));
  await dragPointer(page, { x: cardCenter.x, y: cardCenter.y }, { x: rowCenter.x, y: rowCenter.y });
  await page.waitForFunction(
    (id) => document.querySelector(`.open-page-tab-cell[data-page-id="${id}"]`) !== null,
    page1,
  );
  await page.waitForFunction(
    (id) => document.querySelector(`.open-page-tab-cell[data-page-id="${id}"].is-preview`) === null,
    page1,
  );
  assert.deepEqual(await tabIds(page), [page3, page4, page1]);
  assert.equal(await activeTabId(page), page1, "the dropped page becomes the active tab");
  assert.deepEqual(
    await page.evaluate(() => window.__gridscalr.store.project.pages.map((entry) => entry.id)),
    pagesBeforePin,
    "pinning a page from the Pages panel never changes the project pages",
  );

  // A coarse pointer has no hover preview, tested over a real tab and not the
  // empty part of the row. It needs a context with `hasTouch`, because CDP
  // media emulation does not change `(pointer: coarse)` in Chromium.
  const touchContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
    colorScheme: "dark",
  });
  const touchPage = await touchContext.newPage();
  await openDemoProject(touchPage, { base: vite.base });
  const coarseTab = await boxCenter(touchPage.locator(".open-page-tab").first());
  await touchPage.mouse.move(4, 4);
  await touchPage.mouse.move(coarseTab.x, coarseTab.y);
  await assertNoPreview(touchPage, 500, "a coarse pointer suppresses the hover preview");
  await touchContext.close();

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
    "Open-pages flow passed: preview, pin, menus, close, keyboard, Ctrl+Tab, wheel, drag order, page-card pin, hover preview, coarse pointer, rename, reorder, delete and zero pages.",
  );
} finally {
  await browser?.close();
  await vite?.stop();
}
