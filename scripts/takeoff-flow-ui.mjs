import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  launchBrowser,
  openDemoProject,
  startVite,
  waitForApp,
  waitForToastsGone,
} from "./ui-harness.mjs";

/**
 * The one takeoff flow on the demo project, end to end in the browser:
 * draw a length (measure), give it a category and a free-text room in the
 * inspector (categorize, with the linked/free-text status shown), read the
 * order quantity in the Takeoff tab Summary (quantities → order quantities,
 * same engine as Order), then export CSV in both scopes and check the file
 * matches the scope shown at the buttons.
 */
const port = Number(process.env.GRIDSCALR_TAKEOFF_TEST_PORT ?? 1443);
let vite;
let browser;
let page;

try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await openDemoProject(page, { base: vite.base });

  const measureCount = () =>
    page.evaluate(() =>
      window.__gridscalr.store.project.layers
        .filter((layer) => layer.kind === "measure")
        .reduce((sum, layer) => sum + layer.items.length, 0),
    );
  const before = await measureCount();

  // 1. Measure: draw a length with the Length tool.
  await page.keyboard.press("l");
  const pageSize = await page.evaluate(() => window.__gridscalr.canvas.pageSize());
  assert.ok(pageSize, "the demo page should have a size");
  const canvasBox = await page.locator("#canvas-interaction").boundingBox();
  assert.ok(canvasBox, "the canvas interaction surface should exist");
  const clickPage = async (point) => {
    const screen = await page.evaluate(
      (value) => window.__gridscalr.canvas.pageToScreen(value),
      point,
    );
    await page.mouse.click(canvasBox.x + screen.x, canvasBox.y + screen.y);
    await page.waitForTimeout(150);
  };
  await clickPage({ x: pageSize.width * 0.18, y: pageSize.height * 0.78 });
  await clickPage({ x: pageSize.width * 0.3, y: pageSize.height * 0.78 });
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (count) =>
      window.__gridscalr.store.project.layers
        .filter((layer) => layer.kind === "measure")
        .reduce((sum, layer) => sum + layer.items.length, 0) > count,
    before,
    { timeout: 10000 },
  );
  assert.equal(await measureCount(), before + 1, "one length should have been measured");

  // 2. Categorize: the new length is selected; set Wall + a free-text room.
  const drawn = await page.evaluate((count) => {
    const items = window.__gridscalr.store.project.layers
      .filter((layer) => layer.kind === "measure")
      .flatMap((layer) => layer.items.map((item) => ({ layerId: layer.id, item })));
    return items[items.length - 1];
  }, before);
  await page.evaluate((ref) => window.__gridscalr.store.setSelection([ref]), {
    layerId: drawn.layerId,
    itemId: drawn.item.id,
  });
  await waitForApp(page);
  const categorySelect = page
    .locator(".inspector .field", { hasText: "Category" })
    .locator("select")
    .first();
  await categorySelect.waitFor();
  await categorySelect.selectOption({ label: "Wall" });
  const roomInput = page.locator('.inspector input[list="selection-room-options"]').first();
  await roomInput.waitFor();
  await roomInput.fill("Office");
  await page.keyboard.press("Tab");
  await page.waitForFunction(
    (ref) => {
      const layer = window.__gridscalr.store.project.layers.find(
        (entry) => entry.id === ref.layerId,
      );
      return layer?.items.find((item) => item.id === ref.itemId)?.room === "Office";
    },
    { layerId: drawn.layerId, itemId: drawn.item.id },
    { timeout: 10000 },
  );
  const roomStatus = page.locator(".inspector-room-status");
  await roomStatus.waitFor();
  assert.match(
    (await roomStatus.textContent()) ?? "",
    /Free-text room/,
    "an unlinked room must say so in words",
  );

  // 3+4. Quantities and order quantities in the Takeoff tab Summary.
  await page.getByRole("button", { name: "Takeoff" }).click();
  const panel = page.locator(".schedules-panel");
  await panel.waitFor();
  const pipeline = panel.locator(".takeoff-pipeline");
  await pipeline.waitFor();
  assert.match((await pipeline.textContent()) ?? "", /measurements/);
  const wallsCard = panel.locator(".schedules-card-wallLength");
  await wallsCard.waitFor();
  assert.match((await wallsCard.textContent()) ?? "", /count as walls: Wall/);
  assert.notEqual(
    (await wallsCard.locator(".schedules-card-value").textContent())?.trim(),
    "0.00",
    "the demo Walls card is non-zero out of the box",
  );

  const summary = panel.locator("#takeoff-summary");
  await summary.waitFor();
  await summary.locator(".quantity-panel").waitFor();
  const orderStats = summary.locator(".quantity-stat.is-order .quantity-stat-value");
  assert.ok((await orderStats.count()) > 0, "the summary shows order quantities");
  const orderTexts = await orderStats.allTextContents();
  assert.ok(
    orderTexts.some((text) => Number.parseFloat(text.replace(",", ".")) > 0),
    `an order quantity above zero is shown (got ${orderTexts.join(", ")})`,
  );
  await panel.locator(".schedules-schedule-select").selectOption({ index: 0 });
  const previewHead = await panel
    .locator(".schedules-built-in thead")
    .textContent({ timeout: 10000 });
  assert.match(previewHead ?? "", /Net/);
  assert.match(previewHead ?? "", /Order qty/);

  // 5. Export: scope "As shown" (current page) vs "All pages", file checked.
  const exportBar = panel.locator(".takeoff-export-bar");
  await exportBar.waitFor();
  const scopeSelect = exportBar.locator(".takeoff-export-scope");
  const downloadCsv = async (scope) => {
    await scopeSelect.selectOption(scope);
    const downloadPromise = page.waitForEvent("download", { timeout: 15000 });
    await exportBar.locator('[data-export-kind="quantity-csv"]').click();
    const download = await downloadPromise;
    const path = await download.path();
    assert.ok(path, "the browser fallback should produce a download");
    return readFile(path, "utf8");
  };
  const shownCsv = await downloadCsv("shown");
  assert.match(shownCsv, /Warehouse/, "the shown export holds the current page (Warehouse)");
  assert.doesNotMatch(shownCsv, /Mezzanine/, "the shown export leaves page 2 (Mezzanine) out");
  const allCsv = await downloadCsv("all");
  assert.match(allCsv, /Mezzanine/, "the all-pages export holds every page");

  await waitForToastsGone(page);
  assert.deepEqual(pageErrors, [], `no page errors expected: ${pageErrors.join("; ")}`);
  console.log(
    "takeoff-flow-ui: measure -> categorize -> summary/order -> scoped CSV export passed",
  );
} finally {
  await browser?.close().catch(() => undefined);
  await vite?.stop().catch(() => undefined);
}
