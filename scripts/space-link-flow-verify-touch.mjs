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
  assert.match(touchHint, /Tap measurements to select/);
  assert.doesNotMatch(touchHint, /Esc|Ctrl\/Cmd/);
  const touchHintStyle = await touchPanel.locator(".space-link-flow-hint").evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      fontSize: Number.parseFloat(style.fontSize),
      lineHeight: Number.parseFloat(style.lineHeight),
      overflow: node.scrollWidth > node.clientWidth + 1,
    };
  });
  assert.ok(touchHintStyle.fontSize >= 11, `coarse hint font ${touchHintStyle.fontSize}px`);
  assert.ok(touchHintStyle.lineHeight > touchHintStyle.fontSize, "hint line-height must breathe");
  assert.equal(touchHintStyle.overflow, false, "coarse hint must wrap without overflow");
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
  await touchPage.waitForFunction(
    () =>
      document
        .querySelector('[data-space-link-candidate="item_floor_living"]')
        ?.getAttribute("aria-pressed") === "true",
    null,
    { timeout: 2500 },
  );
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
    await touchPage.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    );
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touchPage.waitForFunction(
    (startPan) => {
      const ui = window.__gridscalr.store.ui;
      return ui.panX !== startPan.panX || ui.panY !== startPan.panY;
    },
    { panX: panBefore.panX, panY: panBefore.panY },
    { timeout: 2500 },
  );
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
  assert.match(swedishHint, /Tryck på mätningar/);
  assert.doesNotMatch(swedishHint, /Esc|Ctrl\/Cmd/);
  const svOverflow = await touchPanel.evaluate((node) => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }));
  assert.ok(
    svOverflow.scrollWidth <= svOverflow.clientWidth + 1,
    `Swedish touch hint should not overflow: ${JSON.stringify(svOverflow)}`,
  );
  await touchPage.screenshot({ path: resolve(outDir, "verify-touch-narrow.png") });

  // Drag near the bottom, raise a panel notice at narrow width and confirm the
  // panel stays clamped with a reachable footer in the coarse layout.
  const touchViewport = touchPage.viewportSize();
  const touchHeaderBox = await touchPanel.locator(".space-link-flow-header").boundingBox();
  await touchPage.mouse.move(touchHeaderBox.x + 80, touchHeaderBox.y + 18);
  await touchPage.mouse.down();
  await touchPage.mouse.move(touchHeaderBox.x + 80, touchViewport.height - 4, { steps: 5 });
  await touchPage.mouse.up();
  await touchPage.locator('.tool-rail [data-tool="pan"]').dispatchEvent("click");
  await touchPage
    .locator(".space-link-flow-live")
    .filter({ hasText: /Ritverktyg är inte tillgängliga/ })
    .waitFor({ state: "visible" });
  await settlePage(touchPage);
  const touchClamp = await touchPanel.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const confirm = node.querySelector(".space-link-flow-confirm");
    const cancel = node.querySelector(".space-link-flow-cancel");
    const inside = (box) =>
      box.left >= 7.5 &&
      box.top >= 7.5 &&
      box.right <= innerWidth - 7.5 &&
      box.bottom <= innerHeight - 7.5;
    const hit = (element) => {
      const box = element.getBoundingClientRect();
      const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return Boolean(target && (target === element || element.contains(target)));
    };
    return {
      within: inside(rect),
      footerWithin:
        inside(confirm.getBoundingClientRect()) && inside(cancel.getBoundingClientRect()),
      confirmHit: hit(confirm),
      cancelHit: hit(cancel),
    };
  });
  assert.equal(touchClamp.within, true, "dragged narrow panel should stay inside the viewport");
  assert.equal(
    touchClamp.footerWithin,
    true,
    "coarse footer actions should stay inside the viewport",
  );
  assert.equal(touchClamp.confirmHit, true, "coarse Confirm should stay clickable");
  assert.equal(touchClamp.cancelHit, true, "coarse Cancel should stay clickable");

  await setLanguage(touchPage, "en");
  await touchPage.keyboard.press("Escape");
  await touchPanel.waitFor({ state: "detached" });
  await cdp.detach();
  assert.deepEqual(errors, [], `touch page errors: ${errors.join(" | ")}`);
  await touchContext.close();
  return {
    coarse: true,
    hint: "touch",
    hintFontSize: touchHintStyle.fontSize,
    hintLineHeight: touchHintStyle.lineHeight,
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
    noticeClamped: touchClamp.within,
    footerClickable: touchClamp.confirmHit && touchClamp.cancelHit,
  };
}
