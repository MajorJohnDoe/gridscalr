import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import {
  closeTakeoffWorkspace,
  createTwoOpenPages,
  DEMO_MEASURE_SCHEDULE_ID,
  launchBrowser,
  makeReferenceProject,
  openCompareProject,
  openDemoProject,
  openFileSubmenu,
  openWorkspaceSchedule,
  repoRoot,
  startVite,
  waitForApp,
  waitForToastsGone,
} from "./ui-harness.mjs";

const port = Number(process.env.GRIDSCALR_UI_PORT ?? 1420);
const pageErrors = [];
let browser;
let vite;

function rgbChannels(value) {
  const match = /^rgba?\(([^)]+)\)$/.exec(value);
  assert.ok(match, `expected a computed rgb colour, got ${value}`);
  return match[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map(Number);
}

function contrastRatio(foreground, background) {
  const channel = (value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = (value) => {
    const [r, g, b] = rgbChannels(value).map((part) => part / 255);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/**
 * Reads the shared row-drag feedback: the insertion line and the held rows.
 * The line is a fixed overlay on the document body, so it is never clipped by
 * a scrolling panel.
 */
function readDropFeedback(page, rowSelector) {
  return page.evaluate((selector) => {
    const line = document.querySelector(".list-drop-line");
    const rect = line?.getBoundingClientRect();
    const style = line ? getComputedStyle(line) : null;
    return {
      present: Boolean(line),
      hidden: line?.hidden ?? true,
      position: style?.position ?? null,
      zIndex: style ? Number(style.zIndex) : 0,
      top: rect?.top ?? null,
      height: rect?.height ?? null,
      inBody: line?.parentElement === document.body,
      held: [...document.querySelectorAll(`${selector}.is-dragging`)].length,
    };
  }, rowSelector);
}

/**
 * The Markups scrollbar thumb must be grabbable and visible (#496). The
 * inspector resizer's negative margin used to overlap the right edge of the
 * main area, so the rightmost part of the thumb track hit the resizer's
 * drag instead of the native scrollbar. The painted thumb was also only
 * ~4 px of a colour close to the panel, so it barely read as a control.
 * The pointer drag runs only where Chromium reserves a classic scrollbar
 * lane (headed); the hit-test and contrast asserts run in every launch.
 *
 * #498 extends the proof past the press: the scroll position is read after
 * `mouse.up()`, the release happens outside the panel, and a stray move
 * afterwards must not keep scrolling (no stuck drag). The panel is a native
 * `overflow: auto` container, so a CDP touch drag on its content must scroll
 * it too; that touch swipe is the evidence that also runs headless, where
 * Chromium uses overlay scrollbars and there is no thumb lane to grab. A pen
 * thumb drag runs alongside the mouse drag wherever a classic lane exists.
 */
async function assertMarkupsScrollbarDrag(page) {
  const wrap = page.locator(".markups-table-wrap");
  await wrap.waitFor();
  const geo = await page.evaluate(() => {
    const node = document.querySelector(".markups-table-wrap");
    const rect = node.getBoundingClientRect();
    return {
      top: rect.top,
      right: rect.right,
      left: rect.left,
      bottom: rect.bottom,
      sbw: node.offsetWidth - node.clientWidth,
      clientHeight: node.clientHeight,
      scrollHeight: node.scrollHeight,
    };
  });
  assert.ok(
    geo.scrollHeight > geo.clientHeight + 100,
    `the Markups table should be scrollable (${geo.scrollHeight}px of content in ${geo.clientHeight}px)`,
  );
  const topmost = await page.evaluate(
    ({ top, right }) => document.elementsFromPoint(right - 1, top + 20)[0]?.className ?? "",
    geo,
  );
  assert.ok(
    !String(topmost).includes("resizer"),
    `the inspector resizer covers the Markups scrollbar track (topmost: ${topmost})`,
  );
  const thumbContrast = await page.evaluate(() => {
    const wrapNode = document.querySelector(".markups-table-wrap");
    const panelNode = document.querySelector(".markups-panel");
    return {
      thumb: getComputedStyle(wrapNode, "::-webkit-scrollbar-thumb").backgroundColor,
      surface: getComputedStyle(panelNode).backgroundColor,
    };
  });
  const ratio = contrastRatio(thumbContrast.thumb, thumbContrast.surface);
  assert.ok(
    ratio >= 2.5,
    `the Markups scrollbar thumb should stand out from the panel (contrast ${ratio.toFixed(2)}:1)`,
  );
  const readScrollTop = () =>
    page.evaluate(() => document.querySelector(".markups-table-wrap")?.scrollTop ?? 0);
  const resetScroll = async () => {
    await page.evaluate(() => {
      const node = document.querySelector(".markups-table-wrap");
      if (node) node.scrollTop = 0;
    });
    await page.waitForTimeout(150);
  };
  const firstVisibleRow = () =>
    page.evaluate(
      () => document.querySelector(".markups-table-wrap tr.markups-row")?.dataset.itemId ?? "",
    );
  if (geo.sbw > 0) {
    const thumbH = Math.max(28, (geo.clientHeight * geo.clientHeight) / geo.scrollHeight);
    const x = geo.right - geo.sbw / 2;
    const y = geo.top + thumbH / 2;
    const firstBefore = await firstVisibleRow();
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let step = 1; step <= 5; step += 1) {
      await page.mouse.move(x, y + step * 24);
      await page.waitForTimeout(80);
    }
    // Release outside the panel, past its left edge (#498): the capture-less
    // native scrollbar must still apply the drag and let go cleanly.
    await page.mouse.move(Math.max(1, geo.left - 80), y + 160);
    await page.waitForTimeout(120);
    await page.mouse.up();
    await page.waitForTimeout(150);
    const scrolled = await readScrollTop();
    assert.ok(
      scrolled > 100,
      `dragging the Markups scrollbar thumb should scroll the table, read after release outside the panel (scrollTop ${scrolled})`,
    );
    const firstAfter = await firstVisibleRow();
    assert.notEqual(
      firstAfter,
      firstBefore,
      "dragging the Markups scrollbar thumb should move the first visible row",
    );
    // No stuck drag: a further move with no button held must not scroll on.
    await page.mouse.move(x, y + 220);
    await page.waitForTimeout(150);
    assert.equal(
      await readScrollTop(),
      scrolled,
      "releasing the Markups scrollbar thumb outside the panel should end the drag",
    );
    await resetScroll();

    // Pen evidence on the same lane, via CDP pointerType pen (#498).
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x,
        y,
        pointerType: "pen",
        button: "none",
      });
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x,
        y,
        pointerType: "pen",
        button: "left",
        clickCount: 1,
      });
      for (let step = 1; step <= 5; step += 1) {
        await cdp.send("Input.dispatchMouseEvent", {
          type: "mouseMoved",
          x,
          y: y + step * 24,
          pointerType: "pen",
          button: "left",
        });
        await page.waitForTimeout(60);
      }
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x,
        y: y + 120,
        pointerType: "pen",
        button: "left",
        clickCount: 1,
      });
    } finally {
      await cdp.detach();
    }
    await page.waitForTimeout(200);
    const penScrolled = await readScrollTop();
    assert.ok(
      penScrolled > 100,
      `dragging the Markups scrollbar thumb with a pen should scroll the table, read after release (scrollTop ${penScrolled})`,
    );
    await resetScroll();
  }

  // Touch evidence (#498): a CDP touch swipe on the content must scroll the
  // native overflow container. This runs in every launch, including headless
  // Chromium where the classic thumb lane above does not exist.
  const touchFirstBefore = await firstVisibleRow();
  const touchX = geo.left + 120;
  const touchY = (geo.top + geo.bottom) / 2;
  const touchSession = await page.context().newCDPSession(page);
  try {
    await touchSession.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 1,
    });
    await touchSession.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: touchX, y: touchY, id: 1 }],
    });
    // Long enough to pass the Markups virtualisation overscan (8 rows), so
    // the first rendered row must change, not only scrollTop.
    for (let step = 1; step <= 12; step += 1) {
      await touchSession.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: touchX, y: touchY - step * 30, id: 1 }],
      });
      await page.waitForTimeout(60);
    }
    await touchSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await touchSession
      .send("Emulation.setTouchEmulationEnabled", { enabled: false })
      .catch(() => undefined);
    await touchSession.detach();
  }
  await page.waitForTimeout(300);
  const touchScrolled = await readScrollTop();
  assert.ok(
    touchScrolled > 50,
    `a touch swipe on the Markups table content should scroll it, read after touch end (scrollTop ${touchScrolled})`,
  );
  assert.notEqual(
    await firstVisibleRow(),
    touchFirstBefore,
    "a touch swipe on the Markups table should move the first visible row",
  );
  await resetScroll();
}

/**
 * Both dock resizers must really drag (#498). The lane change in #496 kept
 * the 4 px `.resizer` handle and its pointer handler, but only the
 * scrollbar hit-test was asserted; a margin regression on either resizer
 * would ship unnoticed. Each drag widens its panel, ends cleanly on release
 * (no `.is-dragging` left behind), and is dragged back so later layout
 * asserts keep the canvas size they were tuned against.
 */
async function assertDockResizerDrag(page) {
  const cases = [
    { panel: ".left-dock", label: "left dock", dragX: 64 },
    { panel: ".inspector", label: "inspector", dragX: -64 },
  ];
  for (const { panel, label, dragX } of cases) {
    const handle = await page.evaluate((panelSelector) => {
      const panelNode = document.querySelector(panelSelector);
      if (!panelNode) return null;
      const panelRect = panelNode.getBoundingClientRect();
      // The dock handle sits at the panel's right edge, the inspector
      // handle at its left edge; match whichever side the handle is on.
      for (const candidate of document.querySelectorAll(".resizer")) {
        if (candidate.hidden) continue;
        const rect = candidate.getBoundingClientRect();
        if (Math.abs(rect.right - panelRect.left) <= 2 || Math.abs(rect.x - panelRect.right) <= 2) {
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        }
      }
      return null;
    }, panel);
    assert.ok(handle, `the ${label} should have a visible resizer handle`);
    const readWidth = () =>
      page.evaluate(
        (selector) => document.querySelector(selector)?.getBoundingClientRect().width ?? 0,
        panel,
      );
    const draggingCount = () =>
      page.evaluate(() => document.querySelectorAll(".resizer.is-dragging").length);
    const widthBefore = await readWidth();
    const startX = handle.x + handle.width / 2;
    const startY = handle.y + 200;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (let step = 1; step <= 4; step += 1) {
      await page.mouse.move(startX + (dragX * step) / 4, startY);
      await page.waitForTimeout(60);
    }
    assert.equal(await draggingCount(), 1, `dragging the ${label} resizer should mark it dragging`);
    await page.mouse.up();
    await page.waitForTimeout(150);
    const widthAfter = await readWidth();
    assert.ok(
      Math.abs(widthAfter - widthBefore) >= 48,
      `dragging the ${label} resizer should resize the panel (${widthBefore}px -> ${widthAfter}px)`,
    );
    assert.equal(
      await draggingCount(),
      0,
      `releasing the ${label} resizer should clear its dragging state`,
    );
    // Restore the width the following asserts were tuned against.
    const restored = await page.evaluate((panelSelector) => {
      const panelNode = document.querySelector(panelSelector);
      if (!panelNode) return null;
      const panelRect = panelNode.getBoundingClientRect();
      for (const candidate of document.querySelectorAll(".resizer")) {
        if (candidate.hidden) continue;
        const rect = candidate.getBoundingClientRect();
        if (Math.abs(rect.right - panelRect.left) <= 2 || Math.abs(rect.x - panelRect.right) <= 2) {
          return { x: rect.x, width: rect.width };
        }
      }
      return null;
    }, panel);
    assert.ok(restored, `the ${label} resizer should still exist after its drag`);
    const backX = restored.x + restored.width / 2;
    await page.mouse.move(backX, startY);
    await page.mouse.down();
    for (let step = 1; step <= 4; step += 1) {
      await page.mouse.move(backX - (dragX * step) / 4, startY);
      await page.waitForTimeout(60);
    }
    await page.mouse.up();
    await page.waitForTimeout(150);
    const widthRestored = await readWidth();
    assert.ok(
      Math.abs(widthRestored - widthBefore) <= 4,
      `dragging the ${label} resizer back should restore its width (${widthBefore}px -> ${widthRestored}px)`,
    );
    assert.equal(await draggingCount(), 0, `the restored ${label} drag should end cleanly`);
  }
}

/**
 * The open-pages row is hidden with no project and with a zero-page project.
 * The shell grid must still give the status bar its normal height and leave the
 * workspace the free space; otherwise the status bar is squeezed to 1 px.
 */
async function assertHiddenRowShell(page, label) {
  const layout = await page.evaluate(() => {
    const shell = document.querySelector(".app-shell");
    const status = document.querySelector(".statusbar");
    const row = document.querySelector(".open-pages-row");
    const workspace = document.querySelector(".workspace");
    const topbar = document.querySelector(".topbar");
    const statusRect = status?.getBoundingClientRect();
    const topbarRect = topbar?.getBoundingClientRect();
    const children = status
      ? [...status.children].map((child) => {
          const rect = child.getBoundingClientRect();
          const style = getComputedStyle(child);
          return {
            width: rect.width,
            height: rect.height,
            bottom: rect.bottom,
            display: style.display,
            visibility: style.visibility,
          };
        })
      : [];
    return {
      rows: shell ? getComputedStyle(shell).gridTemplateRows : "",
      topbarHeight: Math.round(topbarRect?.height ?? 0),
      statusHeight: Math.round(statusRect?.height ?? 0),
      statusBottom: Math.round(statusRect?.bottom ?? 0),
      statusChildren: children.filter(
        (child) =>
          child.display !== "none" &&
          child.visibility !== "hidden" &&
          child.width > 0 &&
          child.height > 0 &&
          child.bottom <= window.innerHeight + 1,
      ).length,
      rowHidden: row?.hidden ?? false,
      rowHeight: Math.round(row?.getBoundingClientRect().height ?? 0),
      workspaceHeight: Math.round(workspace?.getBoundingClientRect().height ?? 0),
      viewportHeight: window.innerHeight,
    };
  });
  assert.equal(layout.rowHidden, true, `${label}: the open-pages row should be hidden`);
  assert.equal(layout.rowHeight, 0, `${label}: the hidden row should have no height`);
  assert.equal(
    layout.statusHeight,
    28,
    `${label}: the status bar should keep its 28 px height (grid: ${layout.rows})`,
  );
  assert.ok(
    layout.statusBottom <= layout.viewportHeight + 1,
    `${label}: the status bar should stay inside the viewport`,
  );
  assert.ok(
    layout.statusChildren > 0,
    `${label}: the status bar children should be visible, not clipped`,
  );
  const freeSpace = layout.viewportHeight - layout.topbarHeight - layout.statusHeight;
  assert.ok(
    Math.abs(layout.workspaceHeight - freeSpace) <= 1,
    `${label}: the workspace should keep the free space (${layout.workspaceHeight} vs ${freeSpace})`,
  );
}

/**
 * The two-tab row: a close control per tab sits inside its cell at 24 × 24, the
 * right-hand hint stays visible at supported widths, and the whole cell (not
 * only its inner content) navigates.
 */
async function assertOpenPagesGeometry(page, label) {
  const geometry = await page.evaluate(() => {
    const cells = [...document.querySelectorAll(".open-page-tab-cell")];
    const close = document.querySelector(".open-page-close");
    const hint = document.querySelector(".open-pages-hint");
    const cellRect = cells[0]?.getBoundingClientRect();
    const closeRect = close?.getBoundingClientRect();
    const hintRect = hint?.getBoundingClientRect();
    const hintStyle = hint ? getComputedStyle(hint) : null;
    return {
      tabs: cells.length,
      cell: cellRect
        ? {
            left: cellRect.left,
            right: cellRect.right,
            top: cellRect.top,
            bottom: cellRect.bottom,
          }
        : null,
      close: closeRect
        ? {
            width: closeRect.width,
            height: closeRect.height,
            left: closeRect.left,
            right: closeRect.right,
            top: closeRect.top,
            bottom: closeRect.bottom,
          }
        : null,
      hintVisible: Boolean(
        hintRect &&
        hintRect.width > 0 &&
        hintRect.height > 0 &&
        hintStyle?.display !== "none" &&
        hintStyle?.visibility !== "hidden",
      ),
    };
  });
  assert.equal(geometry.tabs, 2, `${label}: expected two open tabs`);
  assert.equal(Math.round(geometry.close?.width ?? 0), 24, `${label}: close control width`);
  assert.equal(Math.round(geometry.close?.height ?? 0), 24, `${label}: close control height`);
  assert.ok(
    geometry.cell &&
      geometry.close &&
      geometry.close.left >= geometry.cell.left &&
      geometry.close.right <= geometry.cell.right &&
      geometry.close.top >= geometry.cell.top &&
      geometry.close.bottom <= geometry.cell.bottom,
    `${label}: the close control should sit inside its tab cell`,
  );
  assert.equal(geometry.hintVisible, true, `${label}: the open-pages hint should stay visible`);
}

function readLayerSurfaces(page) {
  return page.evaluate(() => {
    const rows = document.querySelector(".layer-section-rows");
    const foot = document.querySelector(".layer-section-foot");
    const name = document.querySelector(".layer-section-rows .layer-name");
    const dock = document.querySelector(".left-dock");
    if (!rows || !foot || !name || !dock) return null;
    return {
      rows: getComputedStyle(rows).backgroundColor,
      foot: getComputedStyle(foot).backgroundColor,
      text: getComputedStyle(name).color,
      panel: getComputedStyle(dock).backgroundColor,
    };
  });
}

try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  // The hidden open-pages row must not move the workspace or squeeze the status
  // bar, on the welcome screen and with a zero-page project.
  await page.goto(vite.base, { waitUntil: "domcontentloaded" });
  await waitForApp(page);
  await assertHiddenRowShell(page, "welcome 1440x900");
  await page.setViewportSize({ width: 1024, height: 700 });
  await assertHiddenRowShell(page, "welcome 1024x700");
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: "New project…" }).click();
  const newProject = page.getByRole("dialog", { name: "New project" });
  await newProject.waitFor();
  await newProject.getByText("Blank project", { exact: true }).click();
  await newProject.getByRole("button", { name: "Create project" }).click();
  await newProject.waitFor({ state: "detached" });
  await waitForToastsGone(page);
  await assertHiddenRowShell(page, "zero pages 1440x900");
  await page.setViewportSize({ width: 1024, height: 700 });
  await assertHiddenRowShell(page, "zero pages 1024x700");
  await page.setViewportSize({ width: 1440, height: 900 });

  const project = await openDemoProject(page, { base: vite.base });
  assert.equal(project.name, "Northgate Logistics Hub - Takeoff");
  assert.equal(await page.locator(".page-card").count(), 4, "expected four page cards");

  await createTwoOpenPages(page);
  await assertOpenPagesGeometry(page, "two tabs 1440x900");
  const firstTabBox = await page.locator(".open-page-tab-cell").first().boundingBox();
  assert.ok(firstTabBox, "the first open tab should have a bounding box");
  await page.mouse.click(firstTabBox.x + 4, firstTabBox.y + firstTabBox.height / 2);
  await page.waitForFunction(() => document.querySelector(".page-input")?.value === "1");
  await page.setViewportSize({ width: 1024, height: 700 });
  await assertOpenPagesGeometry(page, "two tabs 1024x700");
  await page.setViewportSize({ width: 1440, height: 900 });

  const autosave = await page.evaluate(async () => {
    const legacy = localStorage.getItem("gridscalr.autosave.v1");
    const meta = localStorage.getItem("gridscalr.autosave.meta.v1");
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const count = await new Promise((resolve) => {
        const request = indexedDB.open("gridscalr", 2);
        request.onsuccess = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains("recovery")) {
            database.close();
            resolve(0);
            return;
          }
          const transaction = database.transaction("recovery", "readonly");
          const get = transaction.objectStore("recovery").getAll();
          get.onsuccess = () => {
            database.close();
            resolve(Array.isArray(get.result) ? get.result.length : 0);
          };
          get.onerror = () => {
            database.close();
            resolve(0);
          };
        };
        request.onerror = () => resolve(0);
      });
      if (count > 0) return { records: count, legacy, meta };
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return { records: 0, legacy, meta };
  });
  assert.ok(autosave.records > 0, "a scoped recovery record should be stored in IndexedDB");
  assert.equal(
    await page.locator(".status-project .status-chip").count(),
    1,
    "the status bar should show whether the project is saved",
  );
  assert.equal(
    autosave.legacy,
    null,
    "the legacy localStorage snapshot should be removed after migration",
  );
  assert.equal(
    autosave.meta,
    null,
    "the legacy recovery metadata should be removed after migration",
  );
  assert.equal(
    await page.getByText("Editable", { exact: true }).count(),
    0,
    "the old Editable terminology should be gone",
  );
  await page.getByRole("button", { name: "Unlocked" }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Undo" }).isDisabled(),
    true,
    "undo should start disabled on a freshly loaded project",
  );
  assert.equal(
    await page.getByRole("button", { name: "Redo" }).isDisabled(),
    true,
    "redo should start disabled on a freshly loaded project",
  );

  // Package and send-by-email commands are visible but disabled in the browser
  // fallback, each with a desktop-only reason.
  await openFileSubmenu(page, "Send & share");
  const packageItem = page.getByRole("menuitem", { name: /Share project package/ });
  const openPackageItem = page.getByRole("menuitem", { name: /Open package/ });
  const emailItem = page.getByRole("menuitem", { name: /Send by e-mail/ });
  assert.equal(await packageItem.isDisabled(), true, "package should be desktop-only");
  assert.equal(await openPackageItem.isDisabled(), true, "open package should be desktop-only");
  assert.equal(await emailItem.isDisabled(), true, "send by e-mail should be desktop-only");
  await page.getByRole("menuitem", { name: "Project packages require the desktop app" }).waitFor();
  await page
    .getByRole("menuitem", { name: "Sending by e-mail requires the desktop app" })
    .waitFor();
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__gridscalr.app.openPackageDialogForDocs());
  const packageDialog = page.getByRole("dialog", { name: "Package project" });
  await packageDialog.waitFor();
  assert.equal(
    await packageDialog.getByRole("button", { name: "Create package" }).isDisabled(),
    true,
    "Create package should be disabled in the browser fallback",
  );
  await packageDialog.getByText("Project packages require the desktop app.").waitFor();
  await page.keyboard.press("Escape");
  await packageDialog.waitFor({ state: "detached" });

  // Family rail buttons share a slot and remember the last used variant.
  const circleFamily = page.locator('.tool-family[data-tool-group="circle-arc"]');
  await circleFamily.waitFor();
  assert.equal(await circleFamily.getAttribute("data-display-tool"), "radius");
  // A normal left click opens the measurement flyout and keeps the rail's
  // one-click selection path: the displayed member is already active.
  await circleFamily.click();
  const leftClickFlyout = page.getByRole("dialog", { name: "New measurement options" });
  await leftClickFlyout.waitFor();
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.activeTool),
    "radius",
    "a left click should select the displayed family member",
  );
  await page.keyboard.press("Escape");
  await leftClickFlyout.waitFor({ state: "detached" });
  await circleFamily.click({ button: "right" });
  const circleFlyout = page.getByRole("dialog", { name: "New measurement options" });
  await circleFlyout.waitFor();
  await circleFlyout.getByRole("radio", { name: /Arc/ }).click();
  await circleFlyout.waitFor({ state: "detached" });
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.activeTool),
    "arc",
    "choosing Arc from the family flyout should activate it",
  );
  assert.equal(await circleFamily.getAttribute("data-display-tool"), "arc");
  assert.equal(await circleFamily.getAttribute("aria-pressed"), "true");
  await page.keyboard.press("w");
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.activeTool),
    "diameter",
    "the Diameter shortcut should still work without its own rail button",
  );
  assert.equal(await circleFamily.getAttribute("data-display-tool"), "diameter");
  await page.getByRole("button", { name: /New measurement options/ }).click();
  const contextFamilyFlyout = page.getByRole("dialog", { name: "New measurement options" });
  await contextFamilyFlyout.waitFor();
  await page.keyboard.press("Escape");
  await contextFamilyFlyout.waitFor({ state: "detached" });
  const angleFamily = page.locator('.tool-family[data-tool-group="angle-slope"]');
  await angleFamily.click({ button: "right" });
  const angleFlyout = page.getByRole("dialog", { name: "New measurement options" });
  await angleFlyout.waitFor();
  assert.equal(await angleFlyout.getByRole("radio", { name: /Slope/ }).count(), 1);
  await page.keyboard.press("Escape");
  await angleFlyout.waitFor({ state: "detached" });
  const volumeIcon = await page.locator('[data-tool="volume"]').innerHTML();
  const symbolIcon = await page.locator('[data-tool="symbol"]').innerHTML();
  assert.notEqual(volumeIcon, symbolIcon, "symbol and volume should use different icons");
  await page.keyboard.press("v");
  await page.waitForTimeout(100);

  // The page scale lives in the status bar now, and its chip opens the scale menu.
  assert.equal(
    await page.locator(".scale-card").count(),
    0,
    "Properties should no longer host the scale card",
  );
  const scaleChip = page.locator('.status-chip[aria-haspopup="menu"]');
  await scaleChip.waitFor();
  assert.match(
    (await scaleChip.textContent()) ?? "",
    /1:\d/,
    "the scale chip should show a compact 1:N ratio",
  );
  await scaleChip.click();
  const scaleMenu = page.locator(".popover");
  await scaleMenu.waitFor();
  const scaleMenuText = (await scaleMenu.textContent()) ?? "";
  assert.match(scaleMenuText, /Manual scale/, "the scale menu should offer a manual scale");
  assert.match(scaleMenuText, /Lock scale|Unlock scale/, "the scale menu should offer the lock");
  await page.keyboard.press("Escape");
  await scaleMenu.waitFor({ state: "detached" });

  // The saved/unsaved chip opens the project status popover. The browser
  // fallback cannot write app-data backups, so that action is disabled.
  const statusChip = page.locator('.status-chip[aria-haspopup="dialog"]');
  await statusChip.waitFor();
  await statusChip.click();
  const statusPopover = page.locator(".status-popover");
  await statusPopover.waitFor();
  const statusText = (await statusPopover.textContent()) ?? "";
  assert.match(statusText, /Last saved/, "the popover should show the last save");
  assert.match(statusText, /Last automatic backup/, "the popover should show the last backup");
  assert.match(statusText, /Autosave/, "the popover should show the autosave state");
  assert.match(statusText, /Validation warnings/, "the popover should show validation state");
  assert.equal(
    await statusPopover.getByRole("button", { name: "Backup now" }).isDisabled(),
    true,
    "backup should be disabled in the browser fallback",
  );
  await page.keyboard.press("Escape");
  await statusPopover.waitFor({ state: "detached" });

  // Site coordinates read as a position, with a unit on each axis.
  await page.locator(".statusbar .status-label", { hasText: "Position" }).waitFor();

  const assertContextBarFits = async (label) => {
    const size = await page.locator(".context-bar").evaluate((bar) => ({
      scrollWidth: bar.scrollWidth,
      clientWidth: bar.clientWidth,
    }));
    assert.ok(
      size.scrollWidth <= size.clientWidth + 1,
      `${label}: context bar overflows (${size.scrollWidth}px content in ${size.clientWidth}px)`,
    );
  };

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(250);

  for (const [key, label] of [
    ["v", "Select"],
    ["h", "Pan"],
    ["k", "Calibrate"],
    ["l", "Length"],
    ["a", "Area"],
    ["c", "Count"],
    ["p", "Pen"],
    ["i", "Line"],
    ["u", "Arrow"],
    ["r", "Rectangle"],
    ["o", "Ellipse"],
    ["g", "Highlight"],
    ["t", "Text"],
    ["f", "Pipe / duct"],
    ["b", "Symbol"],
    ["d", "Revision cloud"],
    ["n", "Callout"],
    ["s", "Stamp"],
    ["y", "Revision delta"],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(80);
    await assertContextBarFits(label);
  }

  await page.keyboard.press("a");
  await page.locator(".context-tool", { hasText: "Area" }).waitFor();
  await assertContextBarFits("Area");

  await page.keyboard.press("g");
  await page.getByRole("button", { name: "Choose variants for Highlight" }).click();
  const highlightMenu = page.getByRole("menu", { name: "Highlight variants" });
  await highlightMenu.waitFor();
  assert.ok(
    (await highlightMenu.locator(".tool-fill-swatch").count()) >= 5,
    "Highlight variants should offer the colour palette",
  );
  await page.keyboard.press("Escape");
  await highlightMenu.waitFor({ state: "detached" });
  await page.keyboard.press("a");
  await page.locator(".context-tool", { hasText: "Area" }).waitFor();

  await page.getByRole("button", { name: /New measurement options/ }).click();
  const measureOptions = page.getByRole("dialog", { name: "New measurement options" });
  await measureOptions.waitFor();
  assert.equal(
    await page.evaluate(() => Boolean(document.activeElement?.closest(".tool-flyout"))),
    true,
    "focus should move into the measurement flyout",
  );
  await measureOptions.getByRole("radio", { name: "Rectangle" }).click();
  await measureOptions.getByLabel("Area mode").selectOption("subtract");
  await page.keyboard.press("Escape");
  await measureOptions.waitFor({ state: "detached" });
  assert.match(
    (await page.getByRole("button", { name: /New measurement options/ }).textContent()) ?? "",
    /Rectangle · Deduct/,
    "the New measurement summary should follow the area settings",
  );
  await assertContextBarFits("Area options applied");

  await page.getByRole("button", { name: /New measurement options/ }).click();
  const resetOptions = page.getByRole("dialog", { name: "New measurement options" });
  await resetOptions.waitFor();
  await resetOptions.getByLabel("Area mode").selectOption("add");
  await page.keyboard.press("Escape");
  await resetOptions.waitFor({ state: "detached" });
  assert.match(
    (await page.getByRole("button", { name: /New measurement options/ }).textContent()) ?? "",
    /Add/,
    "the Add mode should be restored from the flyout",
  );

  await page.keyboard.press("d");
  await page.locator(".context-tool", { hasText: "Revision cloud" }).waitFor();
  await assertContextBarFits("Revision cloud");
  await page.getByRole("button", { name: "Choose variants for Revision cloud" }).click();
  const variants = page.getByRole("menu", { name: "Revision cloud variants" });
  await variants.waitFor();
  await page.keyboard.press("Escape");
  await variants.waitFor({ state: "detached" });

  await page.keyboard.press("Control+l");
  const markupsPanel = page.locator(".markups-panel");
  await markupsPanel.waitFor({ state: "visible" });
  await assertMarkupsScrollbarDrag(page);
  await assertDockResizerDrag(page);
  await markupsPanel.getByLabel("Filter markups by page").selectOption("current");
  await markupsPanel.getByLabel("Filter markups by type").selectOption("measure");
  const rows = await markupsPanel.locator("tbody tr[data-item-id]").count();
  assert.ok(rows >= 10, `expected at least 10 measurements on page 1, got ${rows}`);
  assert.equal(
    await markupsPanel.locator("thead th").count(),
    13,
    "the Markups table should expose all thirteen columns",
  );

  // A measurement drawn with an older page scale must warn, not fail silently.
  await page.evaluate(() => {
    window.__gridscalr.store.mutate((project) => {
      const item = project.layers
        .flatMap((layer) => layer.items)
        .find((entry) => entry.id === "item_floor_living");
      if (item?.scale) item.scale.pointsPerMeter *= 2;
    }, "change");
  });
  await page.waitForTimeout(150);
  assert.ok(
    (await markupsPanel.locator(".scale-warning").count()) >= 1,
    "a stale measurement scale should warn in the Markups table",
  );
  const zoomBeforeFocus = await page.evaluate(() => window.__gridscalr.store.ui.zoom);
  const radiatorRow = markupsPanel.locator('[data-item-id="item_count_radiator"]');
  await radiatorRow.locator(".markups-item-label").click();
  await page.waitForTimeout(250);
  const zoomAfterFocus = await page.evaluate(() => window.__gridscalr.store.ui.zoom);
  const zoomRatio = zoomAfterFocus / zoomBeforeFocus;
  // Measured with the 35 px open-pages row: 0.6113 -> 0.8694, a 1.42× fit.
  // The old 1.5× bound was tuned to the taller canvas; 1.35× still catches a
  // failed or barely visible fit without hiding a real regression.
  assert.ok(
    zoomRatio > 1.35,
    `clicking a small Markups row should zoom in (${zoomBeforeFocus} -> ${zoomAfterFocus}, ${zoomRatio.toFixed(2)}×)`,
  );
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.selection[0]?.itemId),
    "item_count_radiator",
    "clicking a Markups row should select it without closing the panel",
  );

  await markupsPanel.locator('[data-item-id="item_floor_living"] .markups-item-label').click();
  await page.waitForTimeout(250);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.selection[0]?.itemId),
    "item_floor_living",
    "clicking a large Markups row should still select it",
  );
  await page.locator(".scale-warning-note").waitFor();

  // Created and Modified columns, range selection and bulk category edit.
  assert.equal(
    await markupsPanel.locator('th[data-column="created"]').count(),
    1,
    "the Markups table should expose a Created column",
  );
  assert.equal(
    await markupsPanel.locator('th[data-column="modified"]').count(),
    1,
    "the Markups table should expose a Modified column",
  );
  assert.match(
    (await markupsPanel.locator("td.markups-time").first().textContent()) ?? "",
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/,
    "the Created column should show YYYY-MM-DD HH:mm",
  );

  const tableRows = markupsPanel.locator("tbody tr.markups-row");
  await tableRows.nth(0).click();
  await page.waitForTimeout(120);
  await tableRows.nth(2).click({ modifiers: ["Shift"] });
  await page.waitForTimeout(150);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.selection.length),
    3,
    "Shift-click should select the whole range between two rows",
  );
  await tableRows.nth(1).click({ modifiers: ["Control"] });
  await page.waitForTimeout(150);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.selection.length),
    2,
    "Ctrl-click should remove one row from the range",
  );

  const rangeIds = await page.evaluate(() =>
    window.__gridscalr.store.ui.selection.map((ref) => ref.itemId),
  );
  await tableRows.nth(0).click({ button: "right" });
  const rangeMenu = page.locator(".popover:not(.popover-submenu)");
  await rangeMenu.waitFor();
  await rangeMenu.getByText("Set category", { exact: true }).click();
  const categorySubmenu = page.locator(".popover-submenu:not([hidden])");
  await categorySubmenu.waitFor();
  await categorySubmenu.getByText("Wall", { exact: true }).click();
  await page.waitForTimeout(200);
  const categoriesApplied = await page.evaluate(
    (ids) =>
      ids.map(
        (id) =>
          window.__gridscalr.store.project.layers
            .flatMap((layer) => layer.items)
            .find((item) => item.id === id)?.categoryId ?? null,
      ),
    rangeIds,
  );
  assert.equal(
    categoriesApplied[0],
    categoriesApplied[1],
    "bulk category should apply to the range",
  );
  const wallCategory = await page.evaluate(
    () =>
      window.__gridscalr.store.project.categories.find((category) => category.name === "Wall")
        ?.id ?? null,
  );
  assert.deepEqual(categoriesApplied, [wallCategory, wallCategory]);

  await radiatorRow.hover();
  await radiatorRow.locator(".markups-rename").click();
  const markupRename = markupsPanel.locator(".markups-name-input");
  await markupRename.waitFor();
  await markupRename.fill("QA radiator");
  await markupRename.press("Enter");
  await page.waitForTimeout(200);
  assert.equal(
    await page.evaluate(
      () =>
        window.__gridscalr.store.project.layers
          .flatMap((layer) => layer.items)
          .find((item) => item.id === "item_count_radiator")?.label,
    ),
    "QA radiator",
    "inline Markups rename should update the item label",
  );

  await page.keyboard.press("Control+l");
  await markupsPanel.waitFor({ state: "hidden" });

  await page.keyboard.press("Control+l");
  await markupsPanel.waitFor({ state: "visible" });

  await markupsPanel.getByRole("button", { name: "Columns" }).click();
  const columnsDialog = page.getByRole("dialog");
  await columnsDialog.waitFor();
  await columnsDialog.getByLabel("Room").uncheck();
  await columnsDialog.getByRole("button", { name: "Apply" }).click();
  await columnsDialog.waitFor({ state: "detached" });
  assert.equal(
    await markupsPanel.locator("thead th").count(),
    12,
    "hiding a Markups column should remove its header",
  );

  await markupsPanel.getByRole("button", { name: "Columns" }).click();
  const columnsAgain = page.getByRole("dialog");
  await columnsAgain.getByLabel("Room").check();
  await columnsAgain.getByRole("button", { name: "Apply" }).click();
  await columnsAgain.waitFor({ state: "detached" });
  assert.equal(
    await markupsPanel.locator("thead th").count(),
    13,
    "restoring the Markups column should bring its header back",
  );

  await markupsPanel.getByRole("button", { name: "More view options" }).click();
  await page.getByRole("button", { name: "Save as new view…" }).click();
  const viewDialog = page.getByRole("dialog");
  await viewDialog.getByLabel("Text").fill("QA view");
  await viewDialog.getByRole("button", { name: "Apply" }).click();
  await viewDialog.waitFor({ state: "detached" });
  const savedView = await page.evaluate(() =>
    window.__gridscalr.store.project.markupsViews.find((view) => view.name === "QA view"),
  );
  assert.ok(savedView, "saving a Markups view should store it in the project");
  assert.equal(
    await markupsPanel.getByLabel("Markups view").inputValue(),
    savedView.id,
    "the saved view should become active",
  );

  await markupsPanel.getByLabel("Markups view").selectOption("");
  await markupsPanel.getByLabel("Filter markups by page").selectOption("all");
  await markupsPanel.getByLabel("Markups view").selectOption(savedView.id);
  assert.equal(
    await markupsPanel.getByLabel("Filter markups by page").inputValue(),
    "current",
    "applying a saved view should restore its page filter",
  );

  // Favourite views are local, appear first and survive a re-render.
  await markupsPanel.getByRole("button", { name: "Pin this view as a favourite" }).click();
  await page.waitForTimeout(150);
  assert.equal(
    await markupsPanel.getByRole("button", { name: "Remove this view from favourites" }).count(),
    1,
    "pinning the active view should expose the unpin action",
  );
  assert.equal(
    await markupsPanel.locator('optgroup[label="Favourite views"]').count(),
    1,
    "a favourite view should appear in the picker's favourite group",
  );
  assert.ok(
    await page.evaluate((viewId) => {
      const key = Object.keys(localStorage).find((name) =>
        name.startsWith("gridscalr.ui.markups.pinned-views.v1."),
      );
      return Boolean(key && localStorage.getItem(key)?.includes(viewId));
    }, savedView.id),
    "the favourite should be stored locally, not in the project",
  );
  assert.equal(
    await page.evaluate(
      (viewId) =>
        window.__gridscalr.store.project.markupsViews.find((view) => view.id === viewId)?.favourite,
      savedView.id,
    ),
    undefined,
    "pinning must not change the saved view or the project file",
  );

  // Collapse-all and expand-all drive every grouping level.
  await markupsPanel.getByLabel("Group markups").selectOption("category");
  await page.waitForTimeout(150);
  assert.ok(
    (await markupsPanel.locator("tbody tr.markups-group-row").count()) > 0,
    "grouping by category should render group rows",
  );
  await markupsPanel.getByRole("button", { name: "Collapse all groups" }).click();
  await page.waitForTimeout(150);
  assert.equal(
    await markupsPanel.locator("tbody tr.markups-row").count(),
    0,
    "collapsing every group should hide all rows",
  );
  await markupsPanel.getByRole("button", { name: "Expand all groups" }).click();
  await page.waitForTimeout(150);
  assert.ok(
    (await markupsPanel.locator("tbody tr.markups-row").count()) > 0,
    "expanding every group should bring the rows back",
  );

  // Takeoff inclusion: excluding a selected row drops it from the Order
  // quantities as one undo step, the Order notice deep-links to the excluded
  // rows, and Undo puts the row back. The active saved view stays attached
  // (resetting it would prompt about unsaved changes); the filters below
  // simply mark it dirty for this scenario.
  await markupsPanel.getByLabel("Filter markups by page").selectOption("all");
  await markupsPanel.getByLabel("Filter markups by type").selectOption("all");
  await markupsPanel.getByLabel("Group markups").selectOption("none");
  await markupsPanel.getByRole("searchbox", { name: "Filter markups" }).fill("Warehouse floor");
  await page.waitForTimeout(200);
  const takeoffRow = markupsPanel.locator('[data-item-id="item_floor_living"]');
  await takeoffRow.locator(".markups-item-label").click();
  await page.waitForTimeout(200);
  const takeoffFlag = () =>
    page.evaluate(
      () =>
        window.__gridscalr.store.project.layers
          .flatMap((layer) => layer.items)
          .find((item) => item.id === "item_floor_living")?.excludedFromTakeoff,
    );
  // The same action from the row context menu: right-click keeps the
  // selection, the Takeoff submenu removes the row, Show outside takeoff
  // filters the list, and one Undo puts the row back.
  await takeoffRow.click({ button: "right" });
  await page.waitForTimeout(200);
  const takeoffContextMenu = page.locator(".popover");
  await takeoffContextMenu.getByRole("button", { name: "Takeoff" }).click();
  await page.waitForTimeout(150);
  await takeoffContextMenu.getByRole("button", { name: "Remove from takeoff" }).click();
  await page.waitForTimeout(250);
  assert.equal(await takeoffFlag(), true, "the Takeoff context-menu submenu should flag the item");
  assert.ok(
    (await takeoffRow.innerText()).includes("Outside takeoff"),
    "the excluded row should say it is outside takeoff after the menu action",
  );
  await takeoffRow.click({ button: "right" });
  await page.waitForTimeout(200);
  await takeoffContextMenu.getByRole("button", { name: "Takeoff" }).click();
  await page.waitForTimeout(150);
  await takeoffContextMenu.getByRole("button", { name: "Show outside takeoff" }).click();
  await page.waitForTimeout(250);
  assert.equal(
    await markupsPanel.getByLabel("Filter markups by takeoff state").inputValue(),
    "excluded",
    "Show outside takeoff in the context menu should open the excluded filter",
  );
  assert.equal(
    await markupsPanel.locator("tbody tr.markups-row").count(),
    1,
    "the context-menu preset should list only the excluded row",
  );
  await markupsPanel.getByLabel("Filter markups by takeoff state").selectOption("all");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(250);
  assert.equal(
    await takeoffFlag(),
    undefined,
    "one Undo should restore takeoff inclusion after the menu action",
  );
  const excludeFromTakeoff = markupsPanel.getByRole("button", { name: "Remove from takeoff" });
  assert.equal(
    await excludeFromTakeoff.isEnabled(),
    true,
    "the takeoff bulk actions should enable with a selection",
  );
  await page.keyboard.press("Control+Alt+q");
  const orderBefore = page.locator("#tws-view-order .quantity-table");
  await orderBefore.waitFor();
  const orderTextBefore = await orderBefore.innerText();
  await closeTakeoffWorkspace(page);
  await page.locator(".tws").waitFor({ state: "hidden" });
  await excludeFromTakeoff.click();
  await page.waitForTimeout(250);
  assert.equal(await takeoffFlag(), true, "removing the row from takeoff should flag the item");
  assert.ok(
    (await takeoffRow.innerText()).includes("Outside takeoff"),
    "the excluded row should say it is outside takeoff",
  );
  await page.keyboard.press("Control+Alt+q");
  const orderAfter = page.locator("#tws-view-order .quantity-table");
  await orderAfter.waitFor();
  assert.notEqual(
    await orderAfter.innerText(),
    orderTextBefore,
    "excluding a row should change the Order quantities",
  );
  const showExcluded = page.locator("#tws-view-order .quantity-notice-action");
  await showExcluded.waitFor();
  await showExcluded.click();
  await page.locator(".tws").waitFor({ state: "hidden" });
  await page.waitForTimeout(250);
  assert.equal(
    await markupsPanel.getByLabel("Filter markups by takeoff state").inputValue(),
    "excluded",
    "the Order notice should open Markups filtered to outside takeoff",
  );
  assert.equal(
    await markupsPanel.locator("tbody tr.markups-row").count(),
    1,
    "the preset should list only the excluded row",
  );
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(250);
  assert.equal(await takeoffFlag(), undefined, "one Undo should restore takeoff inclusion");
  await markupsPanel.getByLabel("Filter markups by takeoff state").selectOption("all");
  await markupsPanel.getByRole("searchbox", { name: "Filter markups" }).fill("");
  await page.waitForTimeout(200);

  // Exclude one of the two Mezzanine-area sources so its Beställning row
  // keeps an included source and shows the excluded-reason group.
  await markupsPanel.getByRole("searchbox", { name: "Filter markups" }).fill("Stair void");
  await page.waitForTimeout(200);
  const stairVoidRow = markupsPanel.locator('[data-item-id="item_floor_stair_void"]');
  await stairVoidRow.locator(".markups-item-label").click();
  await page.waitForTimeout(150);
  await excludeFromTakeoff.click();
  await page.waitForTimeout(250);
  await markupsPanel.getByRole("searchbox", { name: "Filter markups" }).fill("");
  await page.waitForTimeout(200);

  // The dock's Open workspace resumes the last active view (Beställning from
  // the trace/notice flow above); Mängdscheman is one tab click away. Beställning
  // has row selection and trace.
  {
    const schedulesPanel = page.locator(".schedules-panel");
    if (!(await schedulesPanel.isVisible())) {
      await page.getByRole("button", { name: "Takeoff", exact: true }).click();
      await schedulesPanel.waitFor({ state: "visible" });
    }
    await schedulesPanel.locator(".schedules-takeoff-workspace").click();
    const workspace = page.locator(".tws");
    await workspace.waitFor({ state: "visible" });
    await workspace.locator("#tws-view-order").waitFor({ state: "visible" });
    await workspace.locator("#tws-tab-schedules").click();
    const schedulesView = workspace.locator('[data-tws-view="schedules"]');
    await schedulesView.waitFor({ state: "visible" });
    assert.equal(
      await workspace.locator("button.tws-back").count(),
      1,
      "the workspace should have one Back control",
    );
    assert.ok(
      (await workspace.locator(".tws-sched-rail .tws-sched-item").count()) >= 1,
      "the demo schedule should be listed in the workspace schedules rail",
    );
    assert.equal(
      await page.locator(".takeoff-dialog-window").count(),
      0,
      "the old takeoff dialog shell must not open",
    );
    await workspace.locator("#tws-tab-order").click();
    const orderView = workspace.locator("#tws-view-order");
    await orderView.waitFor({ state: "visible" });
    const traceRegions = orderView.locator(".takeoff-trace-region");
    await traceRegions.first().waitFor();
    assert.equal(
      await traceRegions.count(),
      1,
      "Beställning should mount exactly one trace region",
    );
    assert.ok(
      (await traceRegions.first().innerText()).length > 0,
      "the empty Beställning trace inspector should explain what to select",
    );
    const orderRows = orderView.locator(".quantity-table tbody tr");
    assert.ok((await orderRows.count()) >= 1, "Beställning should list quantity rows");
    await orderRows.first().click();
    assert.equal(
      await orderRows.first().getAttribute("aria-selected"),
      "true",
      "clicking a Beställning row should select it",
    );
    await orderView.locator(".takeoff-trace-breakdown").waitFor();
    assert.ok(
      await orderView.locator(".takeoff-trace-included").isVisible(),
      "the selected row should show its included source count",
    );
    if ((await orderRows.count()) > 1) {
      await orderRows.nth(1).focus();
      await page.keyboard.press("Enter");
      assert.equal(
        await orderRows.nth(1).getAttribute("aria-selected"),
        "true",
        "Enter should select a Beställning row",
      );
      assert.equal(
        await orderRows.first().getAttribute("aria-selected"),
        "false",
        "selecting another row should replace the selection",
      );
    }
    await orderView.locator('select[aria-label="Filter quantities by page"]').selectOption("all");
    const excludedRow = orderRows.filter({ hasText: "Mezzanine" }).first();
    await excludedRow.click();
    await orderView.locator('.takeoff-trace-group[data-order-reason="excluded"]').waitFor();
    assert.equal(
      await orderView.locator('[data-order-action="restore"]').isEnabled(),
      true,
      "the excluded reason group should offer restoring the source",
    );
    await orderView.locator(".quantity-kpi-trace").first().click();
    assert.equal(
      await orderView.locator(".tws-order-title-row h4").innerText(),
      "Net area",
      "the KPI trace should render in the same inspector",
    );
    await orderView.locator(".quantity-order-trace").first().click();
    assert.equal(
      await orderRows.first().getAttribute("aria-selected"),
      "true",
      "the row trace button should select its row and clear the KPI trace",
    );
    assert.notEqual(
      await orderView.locator(".tws-order-title-row h4").innerText(),
      "Net area",
      "selecting a row should leave the KPI trace",
    );
    await orderView.getByRole("button", { name: "Reset filters" }).click();
    assert.equal(
      await orderView.locator('select[aria-label="Filter quantities by page"]').inputValue(),
      "current",
      "resetting the trace scenario filters should restore the default current-page scope",
    );
    await workspace.locator("#tws-tab-schedules").click();
    await schedulesView.waitFor({ state: "visible" });
    await closeTakeoffWorkspace(page);
    assert.equal(await workspace.isVisible(), false, "Back should return to the drawing");
  }
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(250);
  assert.equal(
    await page.evaluate(
      () =>
        window.__gridscalr.store.project.layers
          .flatMap((layer) => layer.items)
          .find((item) => item.id === "item_floor_stair_void")?.excludedFromTakeoff,
    ),
    undefined,
    "one Undo should restore the stair-void area after the trace scenario",
  );
  await page.evaluate(() => window.__gridscalr.store.setPage(1));
  await page.waitForTimeout(150);

  // Utrymmen workspace: tree rail, always-form center, search/expand/select,
  // draft validation + save and the explicit room-text action, reverting the
  // two mutations afterwards so later smoke checks keep the demo baseline.
  {
    const previousViewport = page.viewportSize();
    const initialSpaces = await page.evaluate(() => window.__gridscalr.store.project.spaces.length);
    await page.keyboard.press("Control+Alt+r");
    const spacesWorkspace = page.locator(".tws");
    await spacesWorkspace.waitFor({ state: "visible" });
    const spacesView = spacesWorkspace.locator("#tws-view-spaces");
    await spacesView.waitFor({ state: "visible" });
    const spacesRail = spacesView.locator('[data-tws-mount="spaces-rail"]');
    const spacesCenter = spacesView.locator('[data-tws-mount="spaces-center"]');
    assert.equal(await spacesRail.isVisible(), true, "Utrymmen should mount the tree rail");
    assert.equal(await spacesCenter.isVisible(), true, "Utrymmen should mount the form center");
    const spacesInspector = spacesView.locator('[data-tws-mount="spaces-inspector"]');
    assert.equal(await spacesInspector.isVisible(), true, "Utrymmen inspector visible");
    const spacesTree = spacesRail.locator('.tws-space-tree[role="tree"]');
    await spacesTree.waitFor({ state: "visible" });
    assert.ok(
      (await spacesTree.locator('[role="treeitem"]').count()) >= 4,
      "demo spaces should render as accessible tree items",
    );
    assert.equal(
      await spacesTree.locator('[role="treeitem"][aria-selected="true"]').count(),
      1,
      "exactly one Utrymmen tree item should be selected",
    );
    await spacesRail.locator('[data-tree-toggle="space_demo_floor"]').click();
    await page.waitForTimeout(150);
    assert.equal(
      await spacesTree.locator('[role="treeitem"]').count(),
      2,
      "collapsing Ground floor should hide its rooms",
    );
    await spacesRail.locator('[data-tree-toggle="space_demo_floor"]').click();
    await page.waitForTimeout(150);
    assert.equal(await spacesTree.locator('[role="treeitem"]').count(), 4);
    const spacesSearch = spacesRail.locator(".spaces-search");
    await spacesSearch.fill("warehouse");
    await page.waitForTimeout(150);
    assert.deepEqual(await spacesRail.locator(".space-name").allInnerTexts(), [
      "Main building",
      "Ground floor",
      "Warehouse",
    ]);
    await spacesSearch.fill("zzz");
    await page.waitForTimeout(150);
    assert.equal(await spacesRail.locator(".tws-spaces-empty-search").isVisible(), true);
    await spacesRail.locator(".tws-spaces-clear-search").click();
    assert.equal(await spacesSearch.inputValue(), "");
    assert.equal(
      await spacesSearch.evaluate((node) => document.activeElement === node),
      true,
      "clearing search should focus the rail search input",
    );
    await spacesRail.locator('[aria-label="Edit Warehouse"]').click();
    assert.equal(
      await spacesCenter.locator('input[aria-label="Name"]').inputValue(),
      "Warehouse",
      "selecting a tree row should show its production form",
    );
    assert.equal(await spacesInspector.locator(".tws-spaces-insp-title").innerText(), "Warehouse");
    assert.deepEqual(await spacesInspector.locator(".tws-spaces-insp-row-label").allInnerTexts(), [
      "Warehouse floor",
    ]);
    const pickerToggle = spacesInspector.locator(".tws-spaces-insp-picker-toggle");
    await pickerToggle.click();
    const pickerDialog = page.locator(".tws-spaces-insp-picker-dialog");
    await pickerDialog.waitFor({ state: "visible" });
    const box = await pickerDialog.boundingBox();
    const host = await spacesInspector.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(box && host && viewport, "open picker, inspector and viewport should have bounds");
    assert.ok(
      box.width > host.width + 100,
      `the picker dialog should not be squeezed into the inspector (${box.width}px vs ${host.width}px)`,
    );
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= viewport.width + 1 &&
        box.y + box.height <= viewport.height + 1,
      "the picker dialog should stay inside the viewport",
    );
    assert.ok(
      await pickerDialog.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1),
      "the picker dialog should not overflow horizontally",
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1));
    assert.ok((await pickerDialog.locator(".tws-spaces-insp-option").count()) >= 1);
    const pickerRow = pickerDialog.locator(".tws-spaces-insp-option").first();
    assert.ok(
      ((await pickerRow.boundingBox())?.height ?? 0) >= 44,
      "picker rows should be comfortable to select",
    );
    assert.ok(await pickerRow.locator(".tws-spaces-insp-option-area").isVisible());
    await page.keyboard.press("Escape");
    await pickerDialog.waitFor({ state: "detached" });
    assert.equal(
      await pickerToggle.getAttribute("aria-expanded"),
      "false",
      "Escape should close the candidate picker",
    );
    assert.equal(
      await pickerToggle.evaluate((node) => document.activeElement === node),
      true,
      "closing the candidate picker should return focus to its toggle",
    );

    // Drawing-side link/unlink flow: actual canvas hit-testing through the
    // pointer controller, cancel/confirm return to the originating room and
    // one undo restores the demo link state.
    const flowPanel = page.locator(".space-link-flow-panel");
    const flowCanvasPoint = () =>
      page.evaluate(() => {
        const item = window.__gridscalr.store.project.layers
          .flatMap((layer) => layer.items)
          .find((entry) => entry.id === "item_floor_living");
        const pagePoint = {
          x: (item.points[0].x + item.points[1].x) / 2,
          y: (item.points[0].y + item.points[1].y) / 2,
        };
        const local = window.__gridscalr.canvas.pageToScreen(pagePoint);
        const rect = document.getElementById("canvas-interaction").getBoundingClientRect();
        return { x: rect.left + local.x, y: rect.top + local.y };
      });
    const floorSpace = () =>
      page.evaluate(
        () =>
          window.__gridscalr.store.project.layers
            .flatMap((layer) => layer.items)
            .find((entry) => entry.id === "item_floor_living")?.spaceId ?? null,
      );
    const revisionBeforeFlow = await page.evaluate(() => window.__gridscalr.store.revision);
    const floorBeforeFlow = await floorSpace();
    await spacesRail.locator('[data-space-id="space_demo_office"] .space-link-action').click();
    await flowPanel.waitFor({ state: "visible" });
    assert.equal(await spacesWorkspace.isVisible(), false, "flow should minimise the workspace");
    assert.match(
      await flowPanel.locator(".space-link-flow-hint").innerText(),
      /Ctrl\/Cmd/,
      "desktop flow hint should name Ctrl/Cmd zoom",
    );
    const toolChestButton = page.locator("[data-toolchest-btn]");
    assert.equal(await toolChestButton.getAttribute("aria-disabled"), "true");
    await toolChestButton.dispatchEvent("click");
    assert.equal(await page.locator(".toolchest-panel").count(), 0);
    assert.match(
      await flowPanel.locator(".space-link-flow-live").innerText(),
      /Tool Chest tools are unavailable/,
    );
    const panBeforeSpace = await page.evaluate(() => ({
      x: window.__gridscalr.store.ui.panX,
      y: window.__gridscalr.store.ui.panY,
    }));
    await flowPanel.focus();
    const canvasBox = await page.locator("#canvas-interaction").boundingBox();
    await page.keyboard.down("Space");
    await page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      canvasBox.x + canvasBox.width / 2 + 40,
      canvasBox.y + canvasBox.height / 2 + 24,
      { steps: 4 },
    );
    await page.mouse.up();
    await page.keyboard.up("Space");
    await page.waitForTimeout(120);
    const panAfterSpace = await page.evaluate(() => ({
      x: window.__gridscalr.store.ui.panX,
      y: window.__gridscalr.store.ui.panY,
    }));
    assert.ok(
      panAfterSpace.x !== panBeforeSpace.x || panAfterSpace.y !== panBeforeSpace.y,
      "Space+drag with the flow panel focused should pan the drawing",
    );
    const firstFlowPoint = await flowCanvasPoint();
    await page.mouse.click(firstFlowPoint.x, firstFlowPoint.y);
    await page.waitForTimeout(120);
    assert.equal(
      await flowPanel
        .locator('[data-space-link-candidate="item_floor_living"]')
        .getAttribute("aria-pressed"),
      "true",
      "canvas pointer click should select the eligible area measurement",
    );
    const flowRemove = flowPanel.locator(".space-link-flow-remove");
    await flowRemove.focus();
    await flowRemove.click();
    assert.equal(await flowPanel.locator(".space-link-flow-selected-row").count(), 0);
    assert.equal(
      await page.evaluate(() => document.activeElement?.dataset?.spaceLinkCandidate ?? null),
      "item_floor_living",
      "removing the only selected row should focus its candidate toggle",
    );
    await flowPanel.locator(".space-link-flow-cancel").click();
    await flowPanel.waitFor({ state: "detached" });
    await spacesWorkspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
    assert.equal(
      await spacesWorkspace
        .locator('[data-space-id="space_demo_office"]')
        .getAttribute("aria-selected"),
      "true",
      "cancelling the flow should return to the originating room",
    );
    assert.equal(await floorSpace(), floorBeforeFlow);
    assert.equal(await page.evaluate(() => window.__gridscalr.store.revision), revisionBeforeFlow);
    assert.equal(
      await toolChestButton.getAttribute("aria-disabled"),
      null,
      "cancelling the flow should unlock the Tool Chest button",
    );

    const officeLinkAction = spacesRail.locator(
      '[data-space-id="space_demo_office"] .space-link-action',
    );
    await officeLinkAction.focus();
    await page.keyboard.press("Enter");
    await flowPanel.waitFor({ state: "visible" });
    const secondFlowPoint = await flowCanvasPoint();
    await page.mouse.click(secondFlowPoint.x, secondFlowPoint.y);
    await page.waitForTimeout(120);
    await flowPanel.locator(".space-link-flow-confirm").click();
    await flowPanel.waitFor({ state: "detached" });
    await spacesWorkspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
    assert.equal(
      await spacesWorkspace
        .locator('[data-space-id="space_demo_office"]')
        .getAttribute("aria-selected"),
      "true",
      "confirming the flow should return to the target room",
    );
    assert.equal(await floorSpace(), "space_demo_office");
    assert.equal(
      await page.evaluate(() => window.__gridscalr.store.revision),
      revisionBeforeFlow + 1,
      "confirming a multi-select link should be one undo step",
    );
    await page.evaluate(() => window.__gridscalr.store.undo());
    await page.waitForTimeout(150);
    assert.equal(await floorSpace(), floorBeforeFlow);

    await spacesRail.locator('[data-space-id="space_demo_warehouse"] .space-unlink-action').click();
    await flowPanel.waitFor({ state: "visible" });
    assert.equal(await flowPanel.getAttribute("data-mode"), "unlink");
    const thirdFlowPoint = await flowCanvasPoint();
    await page.mouse.click(thirdFlowPoint.x, thirdFlowPoint.y);
    await page.waitForTimeout(120);
    await flowPanel.locator(".space-link-flow-confirm").click();
    await flowPanel.waitFor({ state: "detached" });
    await spacesWorkspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
    assert.equal(await floorSpace(), null, "unlinking from the row minus should clear spaceId");
    await page.evaluate(() => window.__gridscalr.store.undo());
    await page.waitForTimeout(150);
    assert.equal(await floorSpace(), floorBeforeFlow);
    const revisionBeforeDraft = await page.evaluate(() => window.__gridscalr.store.revision);
    await spacesRail.locator(".spaces-add").click();
    await spacesCenter.locator(".tws-space-draft-note").waitFor({ state: "visible" });
    assert.equal(
      await spacesCenter
        .locator('input[aria-label="Name"]')
        .evaluate((node) => document.activeElement === node),
      true,
      "New space should focus the draft name field",
    );
    await spacesCenter.getByRole("button", { name: "Save space" }).click();
    assert.equal(
      await page.evaluate(() => window.__gridscalr.store.revision),
      revisionBeforeDraft,
      "an invalid draft save must not add an undo step",
    );
    assert.equal(
      await spacesCenter.locator(".spaces-form .d-error:not([hidden])").isVisible(),
      true,
      "an empty draft name should show an inline error",
    );
    await spacesCenter.locator(".space-manage-fields-btn").click();
    await spacesWorkspace.locator("#tws-view-definitions").waitFor({ state: "visible" });
    assert.equal(
      await spacesWorkspace.locator('[data-defs-section="fields"]').getAttribute("aria-pressed"),
      "true",
    );
    await spacesWorkspace.locator("#tws-tab-spaces").click();
    await spacesView.waitFor({ state: "visible" });
    await spacesCenter.locator('input[aria-label="Name"]').fill("QA room");
    await spacesCenter.locator('input[aria-label="Name"]').press("Tab");
    await spacesCenter.getByRole("button", { name: "Save space" }).click();
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => window.__gridscalr.store.revision),
      revisionBeforeDraft + 1,
      "saving a new space should be one mutation",
    );
    assert.ok(
      (await spacesRail.locator(".space-name").allInnerTexts()).includes("QA room"),
      "the saved space should appear in the tree",
    );
    const roomText = spacesRail.locator(".spaces-room-text");
    await roomText.waitFor({ state: "visible" });
    const roomTextLabel = await roomText.innerText();
    assert.match(roomTextLabel, /^Create rooms from the room text \(\d+\)…?$/);
    await roomText.click();
    await page.waitForTimeout(250);
    assert.equal(
      (await page.evaluate(() => window.__gridscalr.store.project.spaces.length)) >
        initialSpaces + 1,
      true,
      "room text should create rooms in one mutation",
    );
    await spacesRail.locator(".spaces-room-text").waitFor({ state: "detached" });
    await spacesRail
      .locator('[aria-label="Edit Warehouse"][data-tws-target-id="space_demo_warehouse"]')
      .click();
    await pickerToggle.click();
    await pickerDialog.waitFor({ state: "visible" });
    await page.setViewportSize({ width: 1040, height: 680 });
    await page.waitForTimeout(200);
    const overflow = await spacesView.evaluate((node) => ({
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    }));
    assert.ok(
      overflow.scrollWidth <= overflow.clientWidth + 1,
      `Utrymmen should not overflow horizontally at 1040x680 (${overflow.scrollWidth} > ${overflow.clientWidth})`,
    );
    const narrowBox = await pickerDialog.boundingBox();
    assert.ok(
      narrowBox && narrowBox.width >= 600,
      `narrow picker dialog should keep usable width (${narrowBox?.width ?? 0}px)`,
    );
    assert.ok(
      narrowBox.x >= 0 &&
        narrowBox.y >= 0 &&
        narrowBox.x + narrowBox.width <= 1040 + 1 &&
        narrowBox.y + narrowBox.height <= 680 + 1,
      "narrow picker dialog should fit inside 1040x680",
    );
    assert.ok(
      await pickerDialog.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1),
      "narrow picker dialog should not overflow horizontally",
    );
    await page.keyboard.press("Escape");
    await pickerDialog.waitFor({ state: "detached" });
    if (previousViewport) await page.setViewportSize(previousViewport);
    await closeTakeoffWorkspace(page);
    await spacesWorkspace.waitFor({ state: "hidden" });
    const undo = page.getByRole("button", { name: "Undo" });
    await undo.click();
    await page.waitForTimeout(200);
    await undo.click();
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => window.__gridscalr.store.project.spaces.length),
      initialSpaces,
      "undoing the two smoke mutations should restore the demo spaces",
    );
  }

  // Layers: search, expand-all and a keyboard move inside the kind group.
  await page.locator('.dock-tab[data-tab="layers"]').click();
  const layerRows = page.locator(".layer-row");
  await layerRows.first().waitFor();
  const layerCount = await layerRows.count();
  await page.getByLabel("Filter layers").fill("QA radiator");
  await page.waitForTimeout(150);
  const filteredLayers = await layerRows.count();
  assert.ok(
    filteredLayers >= 1 && filteredLayers < layerCount,
    `the layer filter should narrow the list (${layerCount} -> ${filteredLayers})`,
  );
  await page.getByLabel("Filter layers").fill("");
  await page.waitForTimeout(150);
  assert.equal(await layerRows.count(), layerCount, "clearing the filter should restore the list");

  await page.getByRole("button", { name: "Expand all", exact: true }).click();
  await page.waitForTimeout(150);
  assert.ok(
    (await page.locator(".layer-items").count()) > 0,
    "expand all should open layer item lists",
  );
  await page.getByRole("button", { name: "Collapse all", exact: true }).click();
  await page.waitForTimeout(150);
  assert.equal(
    await page.locator(".layer-items").count(),
    0,
    "collapse all should close layer item lists",
  );

  // A second layer in the same kind group makes the keyboard move observable.
  await page.getByRole("button", { name: "New measurement layer" }).click();
  await page.waitForTimeout(200);
  const measureRows = page.locator('.layer-node[data-layer-kind="measure"]');
  assert.equal(await measureRows.count(), 2, "the demo should now have two measurement layers");
  const measureIdsBefore = await measureRows.evaluateAll((nodes) =>
    nodes.map((node) => node.dataset.layerId),
  );
  await measureRows.first().focus();
  const focusedLayer = await measureRows.first().getAttribute("data-layer-id");
  await page.keyboard.press("Alt+ArrowDown");
  await page.waitForTimeout(250);
  const measureIdsAfter = await measureRows.evaluateAll((nodes) =>
    nodes.map((node) => node.dataset.layerId),
  );
  assert.deepEqual(
    measureIdsAfter.slice(0, 2),
    [measureIdsBefore[1], measureIdsBefore[0]],
    "Alt+ArrowDown should move the focused layer one step down inside its group",
  );
  assert.equal(
    await page.evaluate(() => document.activeElement?.dataset.layerId),
    focusedLayer,
    "the moved layer should keep keyboard focus after the re-render",
  );

  // The row gesture is pointer-based, because the desktop shell owns the OS
  // drag channel on Windows and HTML5 drag events never reach the page there.
  const dragIdsBefore = await measureRows.evaluateAll((nodes) =>
    nodes.map((node) => node.dataset.layerId),
  );
  const firstRowBox = await measureRows.first().boundingBox();
  const secondRowBox = await measureRows.nth(1).boundingBox();
  const dropTargetY = secondRowBox.y + secondRowBox.height - 3;
  await page.mouse.move(
    firstRowBox.x + firstRowBox.width / 2,
    firstRowBox.y + firstRowBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(firstRowBox.x + firstRowBox.width / 2, dropTargetY, { steps: 10 });
  // The feedback is asserted during the gesture, not only by the result: a
  // visible line at the drop boundary plus a held source row.
  const layerFeedback = await readDropFeedback(page, ".layer-node");
  assert.equal(layerFeedback.present, true, "a layer drag should create the insertion line");
  assert.equal(layerFeedback.hidden, false, "the insertion line should be visible during a drag");
  assert.equal(layerFeedback.inBody, true, "the line should be a viewport overlay");
  assert.equal(
    layerFeedback.position,
    "fixed",
    "the line should not be clipped by panel scrolling",
  );
  assert.ok(
    layerFeedback.zIndex > 2000,
    `the line should paint above panels and dialogs (${layerFeedback.zIndex})`,
  );
  assert.ok(
    Math.abs((layerFeedback.top ?? -1) - (secondRowBox.y + secondRowBox.height)) <= 2,
    `the line should sit at the drop boundary (${layerFeedback.top} vs ${dropTargetY})`,
  );
  assert.equal(layerFeedback.held, 1, "the dragged layer row should be visibly held");
  // The line follows the pointer: a frozen line at the grab position was the
  // reported bug.
  await page.mouse.move(firstRowBox.x + firstRowBox.width / 2, firstRowBox.y + 1, { steps: 6 });
  const movedFeedback = await readDropFeedback(page, ".layer-node");
  assert.ok(
    (movedFeedback.top ?? 0) < (layerFeedback.top ?? 0) - 4,
    `the line should follow the pointer (${movedFeedback.top} vs ${layerFeedback.top})`,
  );
  assert.equal(movedFeedback.held, 1, "the row should stay held while it moves");
  await page.mouse.move(firstRowBox.x + firstRowBox.width / 2, dropTargetY, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const settledFeedback = await readDropFeedback(page, ".layer-node");
  assert.equal(settledFeedback.hidden, true, "the line should clear when the drag ends");
  assert.equal(settledFeedback.held, 0, "no row should stay held after the drop");
  const dragIdsAfter = await measureRows.evaluateAll((nodes) =>
    nodes.map((node) => node.dataset.layerId),
  );
  assert.deepEqual(
    dragIdsAfter.slice(0, 2),
    [dragIdsBefore[1], dragIdsBefore[0]],
    "a mouse drag should move the first layer row below the second",
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(250);

  await page.locator('.dock-tab[data-tab="pages"]').click();
  // The Pages list uses the same shared feedback, so the line and the held
  // card are asserted here too.
  const pageCards = page.locator(".page-card");
  const pageBoxFirst = await pageCards.nth(0).boundingBox();
  const pageBoxSecond = await pageCards.nth(1).boundingBox();
  const pageBoxThird = await pageCards.nth(2).boundingBox();
  const pageDropY = pageBoxSecond.y + pageBoxSecond.height - 3;
  await page.mouse.move(pageBoxFirst.x + pageBoxFirst.width / 2, pageBoxFirst.y + 12);
  await page.mouse.down();
  await page.mouse.move(pageBoxFirst.x + pageBoxFirst.width / 2, pageDropY, { steps: 10 });
  const pageFeedback = await readDropFeedback(page, ".page-card");
  assert.equal(pageFeedback.present, true, "a page drag should create the insertion line");
  assert.equal(pageFeedback.hidden, false, "the page insertion line should be visible");
  assert.equal(pageFeedback.inBody, true, "the page line should be a viewport overlay");
  assert.ok(
    Math.abs((pageFeedback.top ?? -1) - pageBoxThird.y) <= 2,
    `the page line should sit at the drop boundary (${pageFeedback.top} vs ${pageBoxThird.y})`,
  );
  assert.equal(pageFeedback.held, 1, "the dragged page card should be visibly held");
  await page.mouse.move(pageBoxFirst.x + pageBoxFirst.width / 2, pageBoxFirst.y + 2, {
    steps: 6,
  });
  const pageMoved = await readDropFeedback(page, ".page-card");
  assert.ok(
    (pageMoved.top ?? 0) < (pageFeedback.top ?? 0) - 4,
    "the page line should follow the pointer",
  );
  await page.mouse.move(pageBoxFirst.x + pageBoxFirst.width / 2, pageDropY, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  assert.deepEqual(
    await pageCards.evaluateAll((nodes) => nodes.slice(0, 2).map((node) => node.dataset.pageId)),
    ["page_demo_2", "page_demo_1"],
    "the first page should move below the second",
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(250);

  // The takeoff builder column list shares the same feedback. It draws the line
  // at the position the column will take, and holds the grabbed column.
  const builderWorkspace = await openWorkspaceSchedule(page, DEMO_MEASURE_SCHEDULE_ID);
  await builderWorkspace.locator("#tws-sched-edit").click();
  const builderDialog = page.getByRole("dialog", { name: "Edit takeoff table" });
  await builderDialog.waitFor();
  const builderColumns = builderDialog.locator(".schedules-builder-column");
  // The builder settles its preview after the dialog mounts; measure only once
  // the layout is final so the pointer lands on a known row.
  await page.waitForTimeout(400);
  const builderBoxes = await builderColumns.evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, left: box.left, width: box.width };
    }),
  );
  assert.ok(builderBoxes.length > 3, "the demo table should have at least four columns");
  const builderHandle = await builderDialog
    .locator(".schedules-builder-handle")
    .first()
    .boundingBox();
  await page.mouse.move(
    builderHandle.x + builderHandle.width / 2,
    builderHandle.y + builderHandle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    builderHandle.x + builderHandle.width / 2,
    (builderBoxes[2].top + builderBoxes[2].bottom) / 2,
    { steps: 8 },
  );
  const builderFeedback = await readDropFeedback(page, ".schedules-builder-column");
  const builderRows = await builderColumns.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().top),
  );
  assert.equal(builderFeedback.present, true, "a builder column drag should create the line");
  assert.equal(builderFeedback.hidden, false, "the builder insertion line should be visible");
  assert.ok(builderFeedback.zIndex > 2000, "the builder line must paint above its dialog window");
  // Dragging the first column down onto the third lands it after that column.
  assert.ok(
    Math.abs((builderFeedback.top ?? -1) - builderRows[3]) <= 2,
    `the builder line should mark the landing slot (${builderFeedback.top} vs ${builderRows[3]})`,
  );
  assert.equal(builderFeedback.held, 1, "the dragged builder column should be visibly held");
  await page.mouse.up();
  await page.waitForTimeout(250);
  await builderDialog.locator(".dlg-foot").getByRole("button", { name: "Close" }).click();
  await builderDialog.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);
  await builderWorkspace.waitFor({ state: "hidden" });
  // A dialog opened from the workspace must paint above the window that opened
  // it (F-143 / #338). The workspace is the parent and the builder is the
  // child, so the shared dialog layer must stack above the workspace content.
  await page.getByRole("menuitem", { name: "View" }).click();
  await page.getByRole("menuitem", { name: "Takeoff settings…" }).click();
  const settingsWorkspace = page.locator(".tws");
  await settingsWorkspace.waitFor({ state: "visible" });
  await settingsWorkspace.locator('[data-tws-tab="schedules"]').click();
  await settingsWorkspace.getByRole("button", { name: "Edit takeoff table…" }).click();
  const nestedBuilder = page.getByRole("dialog", { name: "Edit takeoff table" });
  await nestedBuilder.waitFor();
  await page.waitForTimeout(250);
  const nesting = await page.evaluate(() => {
    const layers = [...document.querySelectorAll(".dialog-layer")].map((layer) => {
      const dialog = layer.querySelector(".modal, .dlg");
      const rect = dialog?.getBoundingClientRect();
      return {
        title: dialog?.querySelector(".modal-titles h2, .dlg-titles h2")?.textContent ?? null,
        z: Number(getComputedStyle(layer).zIndex),
        level: Number(layer.dataset.dialogLevel),
        rect: rect ? { left: rect.left, top: rect.top } : null,
      };
    });
    const workspace = document.querySelector(".takeoff-workspace-host:not([hidden]) .tws");
    const workspaceZ = workspace ? Number(getComputedStyle(workspace).zIndex) || 0 : 0;
    const child = layers.find((entry) => entry.title === "Edit takeoff table");
    const hit = child?.rect && document.elementFromPoint(child.rect.left + 40, child.rect.top + 30);
    return {
      childZ: child?.z ?? 0,
      workspaceZ,
      levelMatches: layers.every((entry) => entry.z === entry.level),
      hitTitle:
        hit?.closest(".modal, .dlg")?.querySelector(".modal-titles h2, .dlg-titles h2")
          ?.textContent ?? null,
    };
  });
  assert.ok(
    nesting.childZ > nesting.workspaceZ,
    `the nested dialog should paint above the workspace (${nesting.childZ} vs ${nesting.workspaceZ})`,
  );
  assert.equal(nesting.levelMatches, true, "every layer should apply its stack level as z-index");
  assert.equal(
    nesting.hitTitle,
    "Edit takeoff table",
    "the visible topmost window at the child's header should be the child",
  );
  await page.keyboard.press("Escape");
  await nestedBuilder.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);
  assert.equal(await settingsWorkspace.isVisible(), false, "Back should close the workspace");

  await page.getByRole("button", { name: "Properties", exact: true }).click();
  await page.waitForTimeout(200);
  await page.locator('.dock-tab[data-tab="pages"]').click();
  // The reorder keeps the moved page on screen and undo restores the order, not
  // the viewer, so go back to the first sheet before the page actions below.
  await page.locator('.page-card[data-page="1"]').click();
  await page.waitForTimeout(150);
  await page.locator('.page-card[data-page="1"]').click({ button: "right" });
  await page.getByRole("button", { name: "Set location…" }).click();
  const locationDialog = page.getByRole("dialog");
  await locationDialog.evaluate((dialog) => {
    // Set values directly; browser autofill in CI can merge consecutive fills
    // into the first input when the fields share a datalist.
    const inputs = dialog.querySelectorAll("input");
    inputs[0].value = "Building A";
    inputs[0].dispatchEvent(new Event("input", { bubbles: true }));
    inputs[1].value = "Floor 2";
    inputs[1].dispatchEvent(new Event("input", { bubbles: true }));
  });
  await locationDialog.getByRole("button", { name: "Apply" }).click();
  await locationDialog.waitFor({ state: "detached" });
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.project.pages[0]?.state.building),
    "Building A",
    "the page location should be stored in the project",
  );

  await markupsPanel.getByLabel("Group markups").selectOption({ label: "Building → Floor → Room" });
  await page.waitForTimeout(150);
  assert.ok(
    (await markupsPanel.locator(".markups-group-row").count()) > 0,
    "grouping should add collapsible group rows",
  );
  assert.equal(
    (await markupsPanel.locator(".markups-group-label").first().textContent())?.trim(),
    "Building A",
  );

  assert.equal(
    await page.locator('.dock-tab[data-tab="symbols"]').count(),
    0,
    "the Symbols tab should be gone; the Symbol tool opens the library",
  );
  await page.keyboard.press("b");
  const symbolSearch = page.getByLabel("Search symbols");
  await symbolSearch.waitFor();
  await symbolSearch.fill("brandsläckare");
  assert.ok(
    (await page.locator(".symbol-tile:visible").count()) >= 1,
    "symbol search should find the Swedish fire-extinguisher term",
  );
  assert.equal(
    await page.locator('[data-symbol-id="fire.hose"]:visible').count(),
    0,
    "symbol search should hide non-matching signs",
  );
  await symbolSearch.fill("");
  await page.locator('[data-symbol-id="fire.extinguisher"]').click();
  await page.getByLabel("Status for the next symbol").selectOption("approved");

  const interaction = page.locator("#canvas-interaction");
  const canvasBox = await interaction.boundingBox();
  assert.ok(canvasBox, "the canvas should be visible");
  await interaction.click({
    position: { x: canvasBox.width * 0.72, y: canvasBox.height * 0.55 },
  });
  await page.waitForTimeout(150);
  const placedSymbol = await page.evaluate(() => {
    const selection = window.__gridscalr.store.ui.selection[0];
    const item = window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === selection?.itemId);
    return item
      ? {
          id: item.id,
          kind: item.kind,
          symbolId: item.symbolId,
          status: item.status,
          rotation: item.rotation ?? 0,
        }
      : null;
  });
  assert.equal(placedSymbol?.kind, "symbol", "the symbol tool should place a symbol");
  assert.equal(placedSymbol?.symbolId, "fire.extinguisher");
  assert.equal(placedSymbol?.status, "approved", "the sticky symbol status should be applied");

  await page.getByRole("tab", { name: /Appearance/ }).click();
  await page.getByLabel("Rotation in degrees").fill("90");
  await page.getByLabel("Rotation in degrees").press("Tab");
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(() => {
      const selection = window.__gridscalr.store.ui.selection[0];
      return window.__gridscalr.store.project.layers
        .flatMap((layer) => layer.items)
        .find((entry) => entry.id === selection?.itemId)?.rotation;
    }),
    90,
    "symbol rotation should be editable in Properties",
  );

  await markupsPanel.getByLabel("Filter markups by type").selectOption("symbol");
  const placedRow = markupsPanel.locator(`[data-item-id="${placedSymbol?.id}"]`);
  await placedRow.waitFor();
  const statusSelect = placedRow.locator(".markups-status-select");
  assert.equal(await statusSelect.inputValue(), "approved");
  await statusSelect.selectOption("missing");
  assert.equal(
    await page.evaluate(
      (id) =>
        window.__gridscalr.store.project.layers
          .flatMap((layer) => layer.items)
          .find((item) => item.id === id)?.status,
      placedSymbol?.id,
    ),
    "missing",
    "the Markups status cell should update symbol status",
  );

  // Bulk status through the row context menu applies to every selected symbol.
  const symbolRows = markupsPanel.locator("tbody tr.markups-row");
  await symbolRows.nth(0).click();
  await page.waitForTimeout(120);
  await symbolRows.nth(1).click({ modifiers: ["Control"] });
  await page.waitForTimeout(150);
  const statusIds = await page.evaluate(() =>
    window.__gridscalr.store.ui.selection.map((ref) => ref.itemId),
  );
  assert.equal(statusIds.length, 2, "two symbol rows should be selected");
  await symbolRows.nth(1).click({ button: "right" });
  const symbolMenu = page.locator(".popover:not(.popover-submenu)");
  await symbolMenu.waitFor();
  await symbolMenu.getByText("Set status", { exact: true }).click();
  const statusSubmenu = page.locator(".popover-submenu:not([hidden])");
  await statusSubmenu.waitFor();
  await statusSubmenu.getByText("Approved", { exact: true }).click();
  await page.waitForTimeout(200);
  const bulkStatuses = await page.evaluate(
    (ids) =>
      ids.map(
        (id) =>
          window.__gridscalr.store.project.layers
            .flatMap((layer) => layer.items)
            .find((item) => item.id === id)?.status ?? null,
      ),
    statusIds,
  );
  assert.deepEqual(bulkStatuses, ["approved", "approved"]);

  // Delete removes every selected row while the table has focus, as one undo step.
  const countItems = () =>
    page.evaluate(() =>
      window.__gridscalr.store.project.layers.reduce(
        (total, layer) => total + layer.items.length,
        0,
      ),
    );
  const beforeDelete = await countItems();
  await symbolRows.nth(1).focus();
  await page.keyboard.press("Delete");
  await page.waitForTimeout(200);
  assert.equal(await countItems(), beforeDelete - 2, "Delete should remove the selected rows");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(200);
  assert.equal(await countItems(), beforeDelete, "the bulk delete should be one undo step");

  await page.keyboard.press("Control+l");
  await markupsPanel.waitFor({ state: "hidden" });

  const undo = page.getByRole("button", { name: "Undo" });
  const redo = page.getByRole("button", { name: "Redo" });
  assert.equal(await undo.isEnabled(), true, "undo should be enabled after earlier edits");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(100);
  assert.equal(await undo.isEnabled(), true, "undo should stay enabled after a nudge");
  await undo.click();
  await page.waitForTimeout(100);
  assert.equal(await redo.isEnabled(), true, "redo should enable after undo");
  await redo.click();

  await page.getByRole("button", { name: "Layers" }).click();
  const measureLayer = page.locator(".layer-row").filter({ hasText: "Measurements" }).first();
  await measureLayer.getByRole("button", { name: /Expand .?Measurements/ }).click();
  const layerItems = page.locator(".layer-items .layer-item-row");
  await layerItems.first().waitFor();
  assert.ok(
    (await layerItems.count()) >= 9,
    `expected the measurement layer to list its items, got ${await layerItems.count()}`,
  );
  await layerItems.filter({ hasText: "Warehouse floor" }).first().click();
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.selection[0]?.itemId),
    "item_floor_living",
    "clicking a layer item should select it",
  );
  const inspectorLayout = await page.evaluate(() => {
    const header = document.querySelector("[data-selection-header]");
    const strip = document.querySelector("[data-layer-strip]");
    return {
      header: Boolean(header),
      strip: Boolean(strip),
      activeLayerSection: Boolean(document.querySelector(".active-layer-section")),
      headerBeforeStrip: Boolean(
        header && strip && header.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    };
  });
  assert.deepEqual(
    inspectorLayout,
    { header: true, strip: true, activeLayerSection: false, headerBeforeStrip: true },
    "a selected markup should show its sticky header above the compact layer strip",
  );
  assert.equal(
    await page.locator(".inspector-section").filter({ hasText: "Measurement units" }).count(),
    0,
    "units should live in Project settings, not in Properties",
  );

  // The right panel header opens Project settings without the menu.
  await page.getByRole("button", { name: "Project settings", exact: true }).click();
  const headerSettings = page.getByRole("dialog");
  await headerSettings.waitFor();
  await headerSettings.getByRole("tab", { name: "Measurements", exact: true }).click();
  const lengthUnit = headerSettings.getByLabel("Project length unit");
  await lengthUnit.selectOption("m");
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.project.settings.lengthUnit),
    "m",
    "Project settings should change the project length unit",
  );
  await lengthUnit.selectOption("mm");
  await page.keyboard.press("Escape");
  await headerSettings.waitFor({ state: "detached" });

  await page.keyboard.press("Control+,");
  const settingsDialog = page.getByRole("dialog");
  await settingsDialog.waitFor();
  assert.ok(
    (await settingsDialog.innerText()).includes("Project data:"),
    "project settings should show the project size",
  );
  await settingsDialog.getByRole("tab", { name: "Measurements", exact: true }).click();
  assert.ok(
    await settingsDialog.getByText("Smart length labels", { exact: true }).count(),
    "project settings should expose smart length labels",
  );
  assert.equal(
    await settingsDialog.getByLabel("Measurement layer colour").count(),
    0,
    "layer colours should live in Preferences, not Project settings",
  );
  await page.keyboard.press("Escape");
  await settingsDialog.waitFor({ state: "detached" });

  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.getByRole("menuitem", { name: "Preferences…" }).click();
  const preferencesDialog = page.getByRole("dialog", { name: "Preferences" });
  await preferencesDialog.waitFor();
  assert.equal(
    await preferencesDialog.getByLabel("CSV format").inputValue(),
    "locale",
    "CSV should default to the locale-aware Excel format",
  );
  const themeSelect = preferencesDialog.getByLabel("Theme");
  await themeSelect.selectOption("light-green");
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.theme),
    "light-green",
    "the light theme should apply without a restart",
  );
  const lightSurfaces = await readLayerSurfaces(page);
  assert.ok(lightSurfaces, "the Layers sections should render their inset surfaces");
  assert.equal(
    lightSurfaces.rows,
    "rgb(241, 245, 250)",
    "Light Green layer rows should use the palette inset",
  );
  assert.equal(
    lightSurfaces.foot,
    "rgb(230, 237, 245)",
    "Light Green should keep a footer strip distinct from the white panel",
  );
  assert.notEqual(lightSurfaces.rows, lightSurfaces.panel, "the rows should read as an inset");
  assert.notEqual(lightSurfaces.foot, lightSurfaces.panel, "the footer should leave the panel");
  const lightContrast = contrastRatio(lightSurfaces.text, lightSurfaces.rows);
  assert.ok(
    lightContrast >= 4.5,
    `layer names should stay legible on the Light Green inset (${lightContrast.toFixed(2)}:1)`,
  );

  // System follows the OS appearance; the light palette must use the same surfaces.
  await page.emulateMedia({ colorScheme: "light" });
  await themeSelect.selectOption("system");
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light-green");
  assert.deepEqual(
    await readLayerSurfaces(page),
    lightSurfaces,
    "System with a light OS should match the Light Green surfaces",
  );

  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.theme === "steel");
  const darkSurfaces = await readLayerSurfaces(page);
  assert.equal(darkSurfaces.rows, "rgb(64, 64, 64)", "Steel layer rows must use the steel inset");
  assert.equal(
    darkSurfaces.foot,
    "rgba(255, 255, 255, 0.1)",
    "Steel footer must keep its own strip",
  );
  assert.notEqual(darkSurfaces.rows, darkSurfaces.panel, "the rows should read as an inset");
  assert.notEqual(darkSurfaces.foot, darkSurfaces.panel, "the footer should leave the panel");

  // Medium Grey keeps the 0.26.0 surfaces it has always had.
  await themeSelect.selectOption("medium-grey");
  const mediumSurfaces = await readLayerSurfaces(page);
  assert.equal(
    mediumSurfaces.rows,
    "rgba(46, 48, 49, 0.68)",
    "Medium Grey layer rows must keep the 0.26.0 surface",
  );
  assert.equal(
    mediumSurfaces.foot,
    "rgba(255, 255, 255, 0.1)",
    "Medium Grey footer must keep the 0.26.0 surface",
  );

  // Every other palette keeps a readable row surface and a footer strip that
  // stays distinct from both the rows and the panel behind them.
  for (const theme of ["dark-grey", "navy", "slate"]) {
    await themeSelect.selectOption(theme);
    const surfaces = await readLayerSurfaces(page);
    assert.ok(surfaces, `${theme}: the Layers sections should render their inset surfaces`);
    assert.notEqual(surfaces.rows, surfaces.panel, `${theme}: rows should read as an inset`);
    assert.notEqual(surfaces.foot, surfaces.panel, `${theme}: the footer should leave the panel`);
    assert.notEqual(surfaces.foot, surfaces.rows, `${theme}: the footer should be its own strip`);
    const ratio = contrastRatio(surfaces.text, surfaces.rows);
    assert.ok(ratio >= 4.5, `${theme}: layer names should stay legible (${ratio.toFixed(2)}:1)`);
  }

  await themeSelect.selectOption("medium-grey");
  await preferencesDialog
    .getByRole("tablist", { name: "Preference categories" })
    .getByRole("tab", { name: "Layers" })
    .click();
  assert.equal(
    await preferencesDialog.getByLabel("Measurement layer colour").inputValue(),
    "#f70808",
    "new measurement layers should default to signal red",
  );
  assert.equal(
    await preferencesDialog.getByLabel("Drawing layer colour").inputValue(),
    "#f2a93b",
    "new drawing layers should keep the orange default",
  );
  await preferencesDialog
    .getByRole("tablist", { name: "Preference categories" })
    .getByRole("tab", { name: "Data" })
    .click();
  assert.ok(
    await preferencesDialog.locator(".settings-section h3", { hasText: "Recovery data" }).count(),
    "Preferences should show the recovery data summary",
  );
  assert.ok(
    await preferencesDialog.getByRole("button", { name: "Clear recovery data" }).count(),
    "Preferences should offer to clear recovery data",
  );
  await page.keyboard.press("Escape");
  await preferencesDialog.waitFor({ state: "detached" });

  // Pseudo-locale: longer labellings must not be clipped in catalogued chrome.
  await page.evaluate(() => window.__gridscalr.setLanguage("en-XA"));
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.getByRole("menuitem", { name: "Preferences…" }).click();
  const pseudoDialog = page.getByRole("dialog");
  await pseudoDialog.waitFor();
  assert.match(await pseudoDialog.innerText(), /⟦⟦/, "the pseudo-locale should be active");
  const clippedLabels = await page.evaluate(() => {
    const found = [];
    for (const element of document.querySelectorAll(".dlg *")) {
      if (element.children.length > 0) continue;
      if (!(element.textContent ?? "").includes("⟦")) continue;
      const style = getComputedStyle(element);
      const clips =
        style.textOverflow === "ellipsis" ||
        style.overflowX === "hidden" ||
        style.overflow === "hidden";
      if (clips && element.scrollWidth > element.clientWidth + 1) {
        found.push(`${element.className || element.tagName}: ${element.textContent}`);
      }
    }
    return found;
  });
  assert.deepEqual(
    clippedLabels,
    [],
    `pseudo-locale labels should not be clipped: ${clippedLabels.join("; ")}`,
  );
  await page.keyboard.press("Escape");
  await pseudoDialog.waitFor({ state: "detached" });
  await page.evaluate(() => window.__gridscalr.setLanguage("en"));

  // Swedish quick start and help chrome.
  await page.evaluate(() => window.__gridscalr.setLanguage("sv"));
  await page.waitForFunction(() => document.documentElement.lang === "sv");
  assert.equal(
    await page.locator(".menubar").innerText(),
    ["Arkiv", "Redigera", "Visa", "Inställningar", "Hjälp"].join("\n"),
    "the menu bar should relabel without a restart",
  );
  assert.match(
    (await page.locator('[data-tool="length"]').getAttribute("title")) ?? "",
    /^Längd/,
    "the tool rail should relabel without a restart",
  );
  assert.deepEqual(
    await page.locator(".dock-tab").allInnerTexts(),
    ["Sidor", "Lager"],
    "the left panel tabs should relabel without a restart",
  );
  assert.match(
    await page.locator(".statusbar").innerText(),
    /Sida/,
    "the status bar should relabel without a restart",
  );

  await page.keyboard.press("F1");
  const swedishHelp = page.getByRole("dialog");
  await swedishHelp.waitFor();
  await swedishHelp.getByRole("tab", { name: "Snabbstart" }).click();
  await swedishHelp.getByText("Kalibrera sidan", { exact: false }).first().waitFor();
  await page.keyboard.press("Escape");
  await swedishHelp.waitFor({ state: "detached" });
  await page.evaluate(() => window.__gridscalr.setLanguage("en"));
  await page.waitForFunction(() => document.documentElement.lang === "en");
  assert.equal(
    await page.locator(".menubar").innerText(),
    ["File", "Edit", "View", "Settings", "Help"].join("\n"),
    "switching back should restore the English menu bar",
  );

  await page.evaluate(() => {
    window.__gridscalrContextPrevented = null;
    document.addEventListener(
      "contextmenu",
      (event) => {
        window.__gridscalrContextPrevented = event.defaultPrevented;
      },
      { once: true },
    );
  });
  await page.locator(".inspector-section").first().click({ button: "right" });
  assert.equal(
    await page.evaluate(() => window.__gridscalrContextPrevented),
    true,
    "Properties should suppress the WebView context menu",
  );

  const drawingLayer = page.locator(".layer-row").filter({ hasText: "Site markups" }).first();
  const drawingNameBox = await drawingLayer.locator(".layer-name").boundingBox();
  assert.ok(drawingNameBox, "the drawing layer name should be visible");
  await page.mouse.dblclick(
    drawingNameBox.x + drawingNameBox.width / 2,
    drawingNameBox.y + drawingNameBox.height / 2,
  );
  const layerRename = page.locator(".layer-name-input");
  await layerRename.waitFor();
  assert.equal(await layerRename.inputValue(), "Site markups");
  await page.keyboard.press("Escape");
  await layerRename.waitFor({ state: "detached" });

  await measureLayer.click({ button: "right" });
  const layerMenu = page.locator(".popover");
  await layerMenu.waitFor();
  await layerMenu.getByRole("button", { name: /Rename/ }).waitFor();
  await page.keyboard.press("Escape");
  await layerMenu.waitFor({ state: "detached" });

  await page.keyboard.press("Control+Alt+q");
  const orderWorkspace = page.locator(".tws");
  await orderWorkspace.waitFor({ state: "visible" });
  const quantities = page.locator("#tws-view-order");
  await quantities.waitFor({ state: "visible" });
  assert.equal(
    await quantities.locator('select[aria-label="Filter quantities by page"]').inputValue(),
    "current",
    "Beställning should reopen on the default current-page scope after the trace scenario",
  );
  assert.equal(
    await quantities.locator(".quantity-kpi").count(),
    4,
    "expected the four order KPIs",
  );
  const orderRows = quantities.locator(".quantity-table tbody tr");
  assert.ok((await orderRows.count()) >= 1, "expected at least one quantity table row");
  assert.equal(
    await quantities.locator(".takeoff-trace-region").count(),
    1,
    "Beställning should keep one trace region",
  );
  await orderRows.first().click();
  assert.equal(
    await orderRows.first().getAttribute("aria-selected"),
    "true",
    "the Beställning row should select after the drawing edit flow",
  );
  await quantities.locator(".takeoff-trace-breakdown").waitFor();
  await quantities.locator(".quantity-kpi-trace").first().click();
  assert.equal(
    await quantities.locator(".tws-order-title-row h4").innerText(),
    "Net area",
    "the KPI trace should render its breakdown in the inspector",
  );
  await quantities.locator(".quantity-order-trace").first().click();
  assert.equal(
    await orderRows.first().getAttribute("aria-selected"),
    "true",
    "the row trace should select its row again",
  );
  await quantities.getByRole("switch", { name: "Include hidden items and layers" }).waitFor();
  await orderWorkspace.getByRole("button", { name: "Export PDF…" }).waitFor();
  assert.equal(
    await page.locator(".quantity-dialog, .modal").count(),
    0,
    "the old order dialog shell must not open",
  );
  await page.keyboard.press("Escape");
  assert.equal(
    await orderWorkspace.isVisible(),
    true,
    "Escape should not close the takeoff workspace",
  );
  await closeTakeoffWorkspace(page);
  await orderWorkspace.waitFor({ state: "hidden" });

  await page.keyboard.press("F1");
  const help = page.getByRole("dialog");
  await help.waitFor();
  assert.equal(await help.getByRole("tab").count(), 5, "expected five help topics");
  await help.getByRole("tab", { name: "Workflows" }).click();
  await help.getByText("Operations technician", { exact: true }).first().waitFor();
  const helpBox = await help.boundingBox();
  assert.ok(
    helpBox && Math.abs(helpBox.width - 1000) <= 1 && Math.abs(helpBox.height - 700) <= 1,
    `the help dialog should use the V5 1000×700 reading size, got ${helpBox?.width ?? 0}×${helpBox?.height ?? 0}px`,
  );
  const helpText = await help.innerText();
  assert.ok(
    !/drifttekniker|förvaltare/i.test(helpText),
    "the English workflows should not include Swedish role names",
  );
  for (let index = 0; index < 20; index += 1) await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => Boolean(document.activeElement?.closest(".dlg"))),
    true,
    "Tab should stay inside the help dialog",
  );
  await page.keyboard.press("Escape");
  await help.waitFor({ state: "detached" });

  await page.keyboard.press("v");
  await page.locator(".context-tool", { hasText: "Select" }).waitFor();
  await waitForApp(page);

  // Closing with unsaved changes offers Save, Discard and Cancel, with Save focused.
  assert.equal(await page.evaluate(() => window.__gridscalr.store.dirty), true);
  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: "Close project" }).click();
  const unsavedDialog = page.getByRole("dialog");
  await unsavedDialog.waitFor();
  assert.equal(await unsavedDialog.getByRole("button", { name: "Save" }).count(), 1);
  assert.equal(await unsavedDialog.getByRole("button", { name: "Discard changes" }).count(), 1);
  assert.equal(await unsavedDialog.getByRole("button", { name: "Cancel" }).count(), 1);
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(() => document.activeElement?.textContent),
    "Save",
    "the safe Save action should receive focus",
  );
  await unsavedDialog.getByRole("button", { name: "Cancel" }).click();
  await unsavedDialog.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => Boolean(window.__gridscalr.store.project)), true);

  const downloadPromise = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /\.gridscalr$/, "expected a .gridscalr download");
  await waitForToastsGone(page);

  const exportDownload = async (label) => {
    await page.getByRole("menuitem", { name: "File" }).click();
    await page.getByRole("menuitem", { name: /^Export/ }).click();
    const pending = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: label }).click();
    return pending;
  };

  const markupsCsv = await exportDownload("Markups to CSV");
  assert.match(markupsCsv.suggestedFilename(), /-markups\.csv$/, "expected a markups CSV export");
  const projectJson = await exportDownload("Project to JSON");
  assert.match(projectJson.suggestedFilename(), /\.json$/, "expected a project JSON export");
  const quantityCsv = await exportDownload("Quantities to CSV");
  assert.match(
    quantityCsv.suggestedFilename(),
    /-quantities\.csv$/,
    "expected a quantity CSV export",
  );
  const quantityXlsx = await exportDownload("Quantities to Excel…");
  assert.match(
    quantityXlsx.suggestedFilename(),
    /-quantities\.xlsx$/,
    "expected a quantity XLSX export",
  );
  const workbookBytes = await readFile(await quantityXlsx.path());
  assert.equal(workbookBytes.subarray(0, 2).toString(), "PK", "the XLSX export should be a ZIP");
  const quantityPdf = await exportDownload("Quantity report (PDF)");
  assert.match(
    quantityPdf.suggestedFilename(),
    /-quantities\.pdf$/,
    "expected a quantity PDF export",
  );

  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /^Export/ }).click();
  const drawingPending = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Drawing PDF…" }).click();
  const drawingDialog = page.getByRole("dialog");
  await drawingDialog.waitFor();
  await drawingDialog.getByRole("button", { name: "Export" }).click();
  const drawingPdf = await drawingPending;
  assert.match(drawingPdf.suggestedFilename(), /-markups\.pdf$/, "expected a drawing PDF export");
  await waitForToastsGone(page);

  // Revision comparison: load a session reference, switch to overlay and export.
  const referencePath = await makeReferenceProject();
  await openCompareProject(page, referencePath);
  const comparePanel = page.locator(".compare-panel");
  assert.match(await comparePanel.innerText(), /CHANGED/i, "expected changed items");
  await page.getByRole("menuitem", { name: "View" }).click();
  assert.equal(
    await page.getByRole("menuitemcheckbox", { name: /Reference view \(same page\)/ }).isDisabled(),
    true,
    "the reference-view menu item should be disabled while a comparison is open",
  );
  await page.keyboard.press("Escape");
  await comparePanel.getByRole("button", { name: "Overlay" }).click();
  assert.equal(
    await page.locator(".canvas-area.is-compare-overlay").count(),
    1,
    "overlay mode should stack the reference pane",
  );
  await comparePanel.locator(".compare-row").first().click();
  await waitForApp(page);
  const comparisonDownload = page.waitForEvent("download");
  await comparePanel.getByRole("button", { name: "Export PDF" }).click();
  const comparisonPdf = await comparisonDownload;
  assert.match(
    comparisonPdf.suggestedFilename(),
    /-comparison\.pdf$/,
    "expected a comparison PDF export",
  );
  await comparePanel.getByRole("button", { name: "Close comparison" }).click();
  await comparePanel.waitFor({ state: "detached" });
  await waitForToastsGone(page);

  // A raw PDF drawing can be the reference: no diff list, but visuals and export.
  await openFileSubmenu(page, "Compare");
  const drawingReferenceChooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Compare with drawing…" }).click();
  const drawingReferenceChooser = await drawingReferenceChooserPromise;
  await drawingReferenceChooser.setFiles(join(repoRoot, "fixtures", "industrial-plan.pdf"));
  await comparePanel.waitFor();
  await waitForApp(page);
  assert.match(
    await comparePanel.innerText(),
    /Drawing reference · 3 pages · no markup comparison/i,
    "a drawing reference should report its page count without a diff",
  );
  assert.equal(
    await comparePanel.locator(".compare-row").count(),
    0,
    "a drawing reference should not show diff rows",
  );
  assert.match(
    (await page.locator(".reference-name").textContent()) ?? "",
    /industrial-plan\.pdf · 3 pages/,
    "the reference bar should name the drawing and page count",
  );
  await comparePanel.getByRole("button", { name: "Hide comparison panel" }).click();
  await comparePanel.waitFor({ state: "hidden" });
  const compareRestore = page.getByRole("button", { name: "Show comparison panel" });
  await compareRestore.waitFor();
  await compareRestore.click();
  await comparePanel.waitFor({ state: "visible" });
  const drawingComparisonDownload = page.waitForEvent("download");
  await comparePanel.getByRole("button", { name: "Export PDF" }).click();
  const drawingComparisonPdf = await drawingComparisonDownload;
  assert.match(
    drawingComparisonPdf.suggestedFilename(),
    /-comparison\.pdf$/,
    "expected a drawing comparison PDF export",
  );
  await page.getByRole("button", { name: "Close reference pane" }).click();
  await page.locator(".canvas-reference").waitFor({ state: "hidden" });

  // The same-page reference view explains how to load a revision.
  await page.keyboard.press("Control+Shift+2");
  await page.locator(".canvas-reference").waitFor({ state: "visible" });
  await page.locator(".reference-hint").waitFor();
  assert.match(
    (await page.locator(".reference-hint").textContent()) ?? "",
    /Showing the same page/,
  );
  assert.equal(
    await page.locator('.reference-source[data-source="same"]').getAttribute("aria-pressed"),
    "true",
    "the same-page source should be active by default",
  );

  // The reference pane can show its own page without moving the primary pane.
  const primaryPage = await page.evaluate(() => window.__gridscalr.store.ui.page);
  const independentPage = primaryPage === 1 ? 2 : 1;
  const referenceInput = page.locator(".reference-page-input");
  await referenceInput.fill(String(independentPage));
  await referenceInput.press("Enter");
  await page.waitForTimeout(250);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.page),
    primaryPage,
    "reference page navigation must not change the primary page",
  );
  assert.equal(
    await referenceInput.inputValue(),
    String(independentPage),
    "the reference page control should show the independent page",
  );
  assert.equal(
    await page.locator(".reference-follow").getAttribute("aria-pressed"),
    "false",
    "choosing a reference page should leave follow-primary mode",
  );
  assert.equal(
    await page.evaluate(() => window.__gridscalr.app.reference.view.currentView.page),
    independentPage,
    "the reference canvas should render the independent page",
  );
  await page.locator(".reference-follow").click();
  await page.waitForTimeout(250);
  assert.equal(
    await referenceInput.inputValue(),
    String(primaryPage),
    "Follow primary should return the reference pane to the primary page",
  );
  assert.equal(
    await page.locator(".reference-follow").getAttribute("aria-pressed"),
    "true",
    "Follow primary should be active again",
  );
  await page.evaluate((target) => window.__gridscalr.store.setPage(target), independentPage);
  await page.waitForTimeout(250);
  assert.equal(
    await referenceInput.inputValue(),
    String(independentPage),
    "the reference pane should follow a primary page change",
  );
  await page.evaluate((target) => window.__gridscalr.store.setPage(target), primaryPage);
  await page.waitForTimeout(200);

  await page.getByRole("button", { name: "Close reference pane" }).click();
  await page.locator(".canvas-reference").waitFor({ state: "hidden" });
  await waitForToastsGone(page);

  // Full-text search over the PDF text layer.
  await page.keyboard.press("Control+Shift+f");
  const searchPanel = page.locator(".search-panel");
  await searchPanel.waitFor();
  await searchPanel.getByLabel("Search drawing text").fill("Warehouse");
  await page.waitForFunction(() => document.querySelectorAll(".search-result").length > 0, null, {
    timeout: 15000,
  });
  assert.ok((await searchPanel.locator(".search-result").count()) > 0);
  await searchPanel.locator(".search-result").first().click();
  await waitForApp(page);
  await searchPanel.getByRole("button", { name: "Close search" }).click();
  await searchPanel.waitFor({ state: "detached" });

  // Page names and page duplication.
  await page.getByRole("button", { name: "Pages", exact: true }).click();
  await page.waitForTimeout(150);
  await page.locator('.page-card[data-page="2"]').click({ button: "right" });
  await page.getByRole("button", { name: "Delete page…" }).click();
  const deletePageDialog = page.getByRole("dialog");
  await deletePageDialog.waitFor();
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(() => document.activeElement?.textContent),
    "Cancel",
    "destructive dialogs should focus Cancel",
  );
  await page.keyboard.press("Escape");
  await deletePageDialog.waitFor({ state: "detached" });
  await page.locator('.page-card[data-page="2"]').click({ button: "right" });
  await page.getByRole("button", { name: "Rename page…" }).click();
  const pageRename = page.getByRole("dialog");
  await pageRename.waitFor();
  await pageRename.getByLabel("Text").fill("Mezzanine review");
  await pageRename.getByRole("button", { name: "Apply" }).click();
  await pageRename.waitFor({ state: "detached" });
  await page.waitForTimeout(200);
  assert.equal(
    await page.locator('.page-card[data-page="2"] .page-title').textContent(),
    "Mezzanine review",
    "renaming a page should update its card",
  );

  const documentsBeforeDuplicate = await page.evaluate(
    () => window.__gridscalr.store.project.documents.length,
  );
  await page.locator('.page-card[data-page="1"]').click({ button: "right" });
  await page.getByRole("button", { name: "Duplicate page…" }).click();
  const duplicatePage = page.getByRole("dialog");
  await duplicatePage.waitFor();
  await duplicatePage.getByRole("button", { name: "Duplicate page" }).click();
  await duplicatePage.waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  assert.equal(await page.locator(".page-card").count(), 5, "duplicating should add one page");
  assert.equal(
    await page.locator('.page-card[data-page="5"] .page-title').textContent(),
    "Ground floor copy",
    "the duplicate should copy the page name",
  );
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.project.documents.length),
    documentsBeforeDuplicate,
    "the duplicate reuses the same source document",
  );

  await page.getByRole("button", { name: "Layers", exact: true }).click();
  await page.getByText(/No layers on Page 5 yet/).waitFor();

  // OCR: append an image-only page, run local OCR and search the result.
  const pngDataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 700;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas context");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000000";
    context.font = "bold 96px sans-serif";
    context.fillText("ROOM A101", 90, 170);
    context.font = "52px sans-serif";
    context.fillText("VENTILATION UNIT V-12", 90, 330);
    context.fillText("FIRE EXTINGUISHER", 90, 440);
    context.fillText("SHEET A-101", 90, 550);
    return canvas.toDataURL("image/png");
  });
  const ocrPdf = await PDFDocument.create();
  const ocrImage = await ocrPdf.embedPng(pngDataUrl);
  const ocrPage = ocrPdf.addPage([600, 350]);
  ocrPage.drawImage(ocrImage, { x: 0, y: 0, width: 600, height: 350 });
  const ocrPath = join(tmpdir(), `gridscalr-ocr-${Date.now()}.pdf`);
  await writeFile(ocrPath, await ocrPdf.save());
  const documentCountBeforeOcr = await page.evaluate(
    () => window.__gridscalr.store.project.documents.length,
  );
  await page.getByRole("menuitem", { name: "File" }).click();
  const ocrChooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Open drawing…" }).click();
  const ocrChooser = await ocrChooserPromise;
  await ocrChooser.setFiles(ocrPath);
  await page.waitForFunction(
    (count) => window.__gridscalr.store.project?.documents.length === count,
    documentCountBeforeOcr + 1,
    { timeout: 15000 },
  );
  await page.waitForTimeout(300);
  await page.keyboard.press("Control+Shift+f");
  await searchPanel.waitFor();
  await searchPanel.getByLabel("Search drawing text").fill("ROOM");
  await searchPanel.getByRole("button", { name: "OCR scans" }).click();
  await page.waitForFunction(
    () => /OCR indexed/.test(document.querySelector(".search-status")?.textContent ?? ""),
    null,
    { timeout: 180000 },
  );
  assert.ok(
    (await searchPanel.locator(".search-result").count()) > 0,
    "OCR should make the scanned page searchable",
  );
  await searchPanel.getByRole("button", { name: "Close search" }).click();
  await searchPanel.waitFor({ state: "detached" });
  await waitForToastsGone(page);

  // Line-type editor: rename/add without touching existing item styles.
  await page.keyboard.press("f");
  const editLineTypes = page.getByRole("button", { name: "Edit line types…" });
  await editLineTypes.waitFor();
  await editLineTypes.click();
  const lineTypeDialog = page.getByRole("dialog", { name: "Line types" });
  await lineTypeDialog.waitFor();
  const lineTypeCount = await page.evaluate(
    () => window.__gridscalr.store.project.lineTypes.length,
  );
  await lineTypeDialog.getByRole("button", { name: "Add line type" }).click();
  await lineTypeDialog.getByRole("button", { name: "Apply" }).click();
  await lineTypeDialog.waitFor({ state: "detached" });
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.project.lineTypes.length),
    lineTypeCount + 1,
    "the line-type editor should add a project line type",
  );

  // The line and pipe tools expose compact dropdown menus for colour and format.
  await page.keyboard.press("i");
  await page.getByRole("button", { name: "Choose variants for Line" }).click();
  const lineOptions = page.getByRole("menu", { name: "Line options" });
  await lineOptions.waitFor();
  await lineOptions.getByRole("menuitemradio", { name: /Dashed/ }).click();
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.lineStyle.dashed),
    true,
    "the line options menu should set the dashed format",
  );
  await lineOptions.getByRole("menuitemradio", { name: /Solid/ }).click();
  await page.keyboard.press("Escape");
  await lineOptions.waitFor({ state: "detached" });

  await page.keyboard.press("f");
  await page.getByRole("button", { name: "Choose variants for Pipe / duct" }).click();
  const pipeOptions = page.getByRole("menu", { name: "Pipe & duct options" });
  await pipeOptions.waitFor();
  await pipeOptions.getByLabel("Line type").waitFor();
  await pipeOptions.getByRole("button", { name: "Signal red" }).waitFor();
  await pipeOptions.getByRole("button", { name: "2 pt" }).waitFor();
  await page.keyboard.press("Escape");
  await pipeOptions.waitFor({ state: "detached" });

  // Rail rows can be reordered with the dialog controls.
  await page.keyboard.press("v");
  await interaction.click({ position: { x: 12, y: 12 } });
  await page.keyboard.press("b");
  await page.locator('[data-set="special"]').click();
  await page.locator('[data-symbol-id="special.rail"]').click();
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.activeTool),
    "rail",
    "the Special library entry should activate the rail tool",
  );
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.25, canvasBox.y + canvasBox.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.6,
    canvasBox.y + canvasBox.height * 0.62,
    {
      steps: 6,
    },
  );
  await page.mouse.up();
  await page.waitForTimeout(200);
  assert.equal(
    await page.evaluate(() =>
      window.__gridscalr.store.project.layers.some((layer) =>
        layer.items.some((item) => item.kind === "rail"),
      ),
    ),
    true,
    "the rail tool should create a rail item",
  );
  const selectionKind = await page.evaluate(() => {
    const selection = window.__gridscalr.store.ui.selection[0];
    if (!selection) return "none";
    const item = window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === selection.itemId);
    return item?.kind ?? "missing";
  });
  assert.equal(selectionKind, "rail", "the new rail should stay selected");
  const closeMarkups = page.getByRole("button", { name: "Close Markups list" });
  if ((await closeMarkups.count()) > 0 && (await closeMarkups.first().isVisible())) {
    await closeMarkups.first().click();
  }
  await page.locator(".inspector button", { hasText: /Edit rail/ }).click();
  const railDialog = page.getByRole("dialog", { name: "I/O rail" });
  await railDialog.waitFor();
  await railDialog.getByRole("button", { name: "Move up" }).nth(1).click();
  await railDialog.getByRole("button", { name: "Apply" }).click();
  await railDialog.waitFor({ state: "detached" });
  const railRows = await page.evaluate(() => {
    const item = window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.kind === "rail");
    return item?.rows?.map((row) => row.label) ?? [];
  });
  assert.equal(railRows[0], "DI", "moving the second rail row up should reorder it");

  // Rich text: a selected word keeps its own run style.
  await page.keyboard.press("Shift+T");
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.2, canvasBox.y + canvasBox.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.45,
    canvasBox.y + canvasBox.height * 0.3,
    {
      steps: 5,
    },
  );
  await page.mouse.up();
  const textEditor = page.locator(".canvas-text-editor-input");
  await textEditor.waitFor();
  await textEditor.fill("Alpha Beta");
  const selectFirstWord = () =>
    textEditor.evaluate((element) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode();
      if (!node) return;
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 5);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      element.dispatchEvent(new Event("keyup", { bubbles: true }));
    });
  const selectionStyle = (property) =>
    page.evaluate((name) => {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return null;
      const node = selection.getRangeAt(0).startContainer;
      const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      return element ? getComputedStyle(element)[name] : null;
    }, property);
  const selectionWeight = () => selectionStyle("fontWeight");
  await selectFirstWord();
  const boldButton = page.locator('.inline-style-strip button[title="Bold"]');
  await boldButton.click();
  assert.equal(
    await selectionWeight(),
    "700",
    "bold should be visible inside the editor before committing",
  );
  await boldButton.click();
  assert.equal(
    await selectionWeight(),
    "400",
    "clicking bold again should remove the run formatting",
  );
  await boldButton.click();
  const underlineButton = page.locator('.inline-style-strip button[title="Underline"]');
  await underlineButton.click();
  assert.ok(
    (await selectionStyle("textDecorationLine"))?.includes("underline"),
    "underline should be visible inside the editor before committing",
  );
  await underlineButton.click();
  assert.ok(
    !(await selectionStyle("textDecorationLine"))?.includes("underline"),
    "clicking underline again should remove it immediately",
  );
  await page.locator(".inline-style-strip .is-primary").click();
  await textEditor.waitFor({ state: "detached" });
  const richBox = await page.evaluate(() => {
    const item = window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.kind === "textbox" && entry.text === "Alpha Beta");
    return item ? { runs: item.runs ?? null, background: item.textBackground ?? null } : null;
  });
  assert.equal(richBox?.runs?.[0]?.text, "Alpha");
  assert.equal(richBox?.runs?.[0]?.bold, true, "the selected word should become bold");
  assert.equal(richBox?.runs?.map((run) => run.text).join(""), "Alpha Beta");
  assert.equal(richBox?.background, null, "new text boxes should start transparent");

  // Schematic set filter, header placement and the optional free-text tag.
  await page.keyboard.press("b");
  const schematicTab = page.getByRole("tab", { name: "Schematic" });
  await schematicTab.waitFor();
  await schematicTab.click();
  await symbolSearch.fill("fläkt");
  assert.ok(
    (await page.locator('[data-symbol-id="schematic.fan"]:visible').count()) === 1,
    "schematic search should find the Swedish fan term",
  );
  assert.equal(
    await page.locator('[data-symbol-id="schematic.pump"]:visible').count(),
    0,
    "schematic search should hide non-matching symbols",
  );
  await symbolSearch.fill("");
  await page.locator('[data-symbol-id="schematic.fan"]').click();
  await interaction.click({
    position: { x: canvasBox.width * 0.45, y: canvasBox.height * 0.45 },
  });
  await page.waitForTimeout(150);
  await page.getByRole("tab", { name: "Symbol", exact: true }).click();
  await page.getByLabel("Tag", { exact: true }).fill("FF-01");
  await page.getByLabel("Tag", { exact: true }).press("Tab");
  await page.waitForTimeout(120);
  const schematicItem = await page.evaluate(() => {
    const selection = window.__gridscalr.store.ui.selection[0];
    return window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === selection?.itemId);
  });
  assert.equal(schematicItem?.symbolId, "schematic.fan");
  assert.equal(schematicItem?.tag, "FF-01", "the free-text tag should persist on the symbol");
  assert.equal(schematicItem?.symbolSize, 40, "schematic symbols use their default size");

  // The add-page source dialog hides sheet fields for imports and can append a blank A2 page.
  await page.evaluate(() => {
    void window.__gridscalr.app.addPageFlow();
  });
  const sourceDialog = page.getByRole("dialog", { name: "Add page" });
  await sourceDialog.waitFor();
  assert.equal(
    await sourceDialog.locator(".source-fields").isHidden(),
    true,
    "PDF/TIF import should not show template, paper or name fields",
  );
  await sourceDialog.getByText("Operation card sheet", { exact: true }).click();
  assert.equal(await sourceDialog.locator(".source-fields").isVisible(), true);
  assert.equal(
    await sourceDialog.locator(".d-field", { hasText: "Template" }).isVisible(),
    true,
    "sheet templates should be selectable for operation card sheets",
  );
  await sourceDialog.getByText("Blank page", { exact: true }).click();
  assert.equal(
    await sourceDialog.locator(".d-field", { hasText: "Template" }).isHidden(),
    true,
    "blank pages should not offer a template",
  );
  await sourceDialog.locator("select").last().selectOption("A2");
  await sourceDialog.locator('input[type="text"]').fill("Blank A2");
  const documentCount = await page.evaluate(
    () => window.__gridscalr.store.project.documents.length,
  );
  await sourceDialog.locator(".dlg-foot .is-primary").click();
  await page.waitForFunction(
    (count) => window.__gridscalr.store.project.documents.length === count,
    documentCount + 1,
    { timeout: 15_000 },
  );
  const blankDocument = await page.evaluate(() =>
    window.__gridscalr.store.project.documents.at(-1),
  );
  assert.equal(blankDocument.template.id, "gridscalr.blank");
  assert.equal(blankDocument.template.paper, "A2");
  assert.deepEqual(blankDocument.template.fields, {}, "blank pages should have no sheet fields");
  await page.locator('.dock-tab[data-tab="pages"]').click();
  await page.locator(".page-card").last().waitFor();
  assert.equal(
    await page.locator(".page-card").last().locator(".page-badge", { hasText: "Blank" }).count(),
    1,
    "the new page should be marked as blank",
  );

  // Common laptop sizes and high OS scaling keep the primary actions in view.
  const originalViewport = page.viewportSize();
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1024, height: 640 },
    { width: 760, height: 560 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(200);
    const fits = await page.evaluate(() => {
      const within = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return false;
        const rect = element.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.left >= -1 &&
          rect.right <= window.innerWidth + 1 &&
          rect.top >= -1 &&
          rect.bottom <= window.innerHeight + 1
        );
      };
      return {
        menu: within(".menubar"),
        rail: within(".tool-rail"),
        zoom: within(".status-controls"),
        save: within(".status-project"),
        overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
      };
    });
    assert.equal(fits.menu, true, `the menu should fit at ${size.width}×${size.height}`);
    assert.equal(fits.rail, true, `the tool rail should fit at ${size.width}×${size.height}`);
    assert.equal(fits.zoom, true, `status controls should fit at ${size.width}×${size.height}`);
    assert.equal(fits.save, true, `the save status should fit at ${size.width}×${size.height}`);
    assert.equal(
      fits.overflow,
      true,
      `the shell should not overflow at ${size.width}×${size.height}`,
    );
  }
  if (originalViewport) await page.setViewportSize(originalViewport);

  // Discarding at the end returns to the welcome screen.
  assert.equal(await page.evaluate(() => window.__gridscalr.store.dirty), true);
  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: "Close project" }).click();
  const discardDialog = page.getByRole("dialog");
  await discardDialog.waitFor();
  await discardDialog.getByRole("button", { name: "Discard changes" }).click();
  await discardDialog.waitFor({ state: "detached" });
  await page.waitForFunction(() => !window.__gridscalr.store.project, null, { timeout: 15_000 });
  assert.equal(
    await page.locator(".welcome-card").isVisible(),
    true,
    "discarding should return to the welcome screen",
  );

  assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
  console.log(`UI smoke passed: ${repoRoot}`);
} finally {
  await browser?.close();
  await vite?.stop();
}
