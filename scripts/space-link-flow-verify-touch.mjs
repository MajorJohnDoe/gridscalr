import assert from "node:assert/strict";
import { resolve } from "node:path";
import { openDemoProject, openSpacesRegister, setLanguage, settlePage } from "./ui-harness.mjs";
import { canvasPoint, ensureTree, openFlow, seed } from "./space-link-flow-verify-helpers.mjs";

export async function runTouchScenario(browser, base, outDir) {
  const touchContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    hasTouch: true,
  });
  const touchPage = await touchContext.newPage();
  const errors = [];
  touchPage.on("pageerror", (error) => errors.push(error.message));
  await openDemoProject(touchPage, { base });
  await seed(touchPage);
  await settlePage(touchPage);
  await touchPage.setViewportSize({ width: 600, height: 700 });
  await settlePage(touchPage);
  const touchWorkspace = await openSpacesRegister(touchPage);
  const touchRailToggle = touchWorkspace.locator('[data-tws-layout-toggle="rail"]');
  if (await touchRailToggle.isVisible()) await touchRailToggle.click();
  const touchRail = await ensureTree(touchPage, touchWorkspace);
  assert.equal(await touchPage.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
  const touchPanel = await openFlow(touchPage, touchRail, "space_demo_warehouse", "unlink");
  await settlePage(touchPage);
  const touchHint = await touchPanel.locator(".space-link-flow-hint").innerText();
  assert.match(touchHint, /Tap an area to select/);
  assert.doesNotMatch(touchHint, /Ctrl\/Cmd/);
  const touchSizes = await touchPanel.locator("button").evaluateAll((nodes) =>
    nodes
      .filter((node) => node.getClientRects().length > 0)
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return { className: node.className, width: rect.width, height: rect.height };
      }),
  );
  assert.ok(touchSizes.length > 0, "touch panel should expose visible buttons");
  const tooSmall = touchSizes.filter((size) => size.width < 44 || size.height < 44);
  assert.deepEqual(
    tooSmall,
    [],
    `flow panel controls must be at least 44×44: ${JSON.stringify(tooSmall)}`,
  );
  const touchBox = await touchPanel.boundingBox();
  assert.ok(touchBox.width <= 584 + 1, `touch narrow panel width ${touchBox.width}`);
  const touchOverflow = await touchPanel.evaluate((node) => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }));
  assert.ok(
    touchOverflow.scrollWidth <= touchOverflow.clientWidth + 1,
    `touch flow panel overflow ${JSON.stringify(touchOverflow)}`,
  );

  await touchPage.setViewportSize({ width: 1280, height: 800 });
  await settlePage(touchPage);
  const measurePoint = await canvasPoint(touchPage, "item_floor_living");
  const canvasBox = await touchPage.locator("#canvas-interaction").boundingBox();
  assert.ok(
    canvasBox &&
      measurePoint.x >= canvasBox.x &&
      measurePoint.x <= canvasBox.x + canvasBox.width &&
      measurePoint.y >= canvasBox.y &&
      measurePoint.y <= canvasBox.y + canvasBox.height,
    `tap target should be inside the canvas: ${JSON.stringify({ measurePoint, canvasBox })}`,
  );
  await touchPage.touchscreen.tap(measurePoint.x, measurePoint.y);
  await touchPage.waitForTimeout(220);
  assert.equal(
    await touchPanel
      .locator('[data-space-link-candidate="item_floor_living"]')
      .getAttribute("aria-pressed"),
    "true",
    "one touch tap should select on release",
  );
  assert.equal(await touchPanel.locator(".space-link-flow-selected-row").count(), 1);

  const panBefore = await touchPage.evaluate(() => ({
    panX: window.__gridscalr.store.ui.panX,
    panY: window.__gridscalr.store.ui.panY,
  }));
  const cdp = await touchContext.newCDPSession(touchPage);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  const start = [
    { x: measurePoint.x - 18, y: measurePoint.y, id: 1 },
    { x: measurePoint.x + 18, y: measurePoint.y, id: 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: start });
  for (let step = 1; step <= 3; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: start.map((point) => ({
        ...point,
        x: point.x + step * 14,
        y: point.y + step * 10,
      })),
    });
    await touchPage.waitForTimeout(60);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touchPage.waitForTimeout(220);
  const panAfter = await touchPage.evaluate(() => ({
    panX: window.__gridscalr.store.ui.panX,
    panY: window.__gridscalr.store.ui.panY,
  }));
  assert.notDeepEqual(
    panAfter,
    panBefore,
    "two-finger drag over the measurement should pan the canvas",
  );
  assert.equal(
    await touchPanel
      .locator('[data-space-link-candidate="item_floor_living"]')
      .getAttribute("aria-pressed"),
    "true",
    "two-finger pan must not toggle selection",
  );
  assert.equal(await touchPanel.locator(".space-link-flow-selected-row").count(), 1);
  assert.match(
    await touchPanel.locator(".space-link-flow-live").innerText(),
    /1 measurement selected/,
  );

  await touchPage.setViewportSize({ width: 600, height: 700 });
  await setLanguage(touchPage, "sv");
  await settlePage(touchPage);
  const swedishHint = await touchPanel.locator(".space-link-flow-hint").innerText();
  assert.match(swedishHint, /Tryck på en yta/);
  assert.doesNotMatch(swedishHint, /Ctrl\/Cmd/);
  const svOverflow = await touchPanel.evaluate((node) => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }));
  assert.ok(
    svOverflow.scrollWidth <= svOverflow.clientWidth + 1,
    `Swedish touch hint should not overflow: ${JSON.stringify(svOverflow)}`,
  );
  await touchPage.screenshot({ path: resolve(outDir, "verify-touch-narrow.png") });
  await setLanguage(touchPage, "en");
  await touchPage.keyboard.press("Escape");
  await touchPanel.waitFor({ state: "detached" });
  await cdp.detach();
  assert.deepEqual(errors, [], `touch page errors: ${errors.join(" | ")}`);
  await touchContext.close();
  return {
    coarse: true,
    hint: "touch",
    buttons: touchSizes.length,
    minButton: {
      width: Math.min(...touchSizes.map((size) => size.width)),
      height: Math.min(...touchSizes.map((size) => size.height)),
    },
    width: touchBox.width,
    tapSelected: true,
    twoFingerPan: true,
    selectionAfterGesture: 1,
    swedishHint: true,
  };
}
