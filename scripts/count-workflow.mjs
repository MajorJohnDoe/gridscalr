import assert from "node:assert/strict";
import {
  launchBrowser,
  openDemoProject,
  startVite,
  waitForApp,
  waitForToastsGone,
} from "./ui-harness.mjs";

const port = Number(process.env.GRIDSCALR_COUNT_TEST_PORT ?? 1432);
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

  // Add a project count type through the real Takeoff settings workflow.
  await page.getByRole("menuitem", { name: "View" }).click();
  await page.getByRole("menuitem", { name: "Takeoff settings…" }).click();
  const hub = page.getByRole("dialog", { name: "Takeoff settings" });
  await hub.waitFor();
  await hub.getByLabel("New name").waitFor();
  await hub.getByLabel("New name").fill("Socket");
  await hub.getByLabel("Kind").selectOption("count");
  const addButton = hub.getByRole("button", { name: "Add", exact: true });
  await addButton.click();
  const socketInProject = () =>
    page.waitForFunction(
      () => window.__gridscalr.store.project.countTypes.some((entry) => entry.label === "Socket"),
      null,
      { timeout: 3000 },
    );
  const added = await socketInProject()
    .then(() => true)
    .catch(() => false);
  if (!added) {
    // A rare click can be lost on a busy CI runner. Refill and retry once;
    // the store check above tells us whether the first click landed.
    await hub.getByLabel("New name").fill("Socket");
    await addButton.click();
  }
  await page.waitForFunction(
    () => window.__gridscalr.store.project.countTypes.some((entry) => entry.label === "Socket"),
    null,
    { timeout: 30000 },
  );
  await hub.getByLabel("Glyph for Socket").selectOption("fixture");
  const socketName = hub.getByLabel("Count type name: Socket");
  await socketName.waitFor();
  await socketName.fill("Power socket");
  await socketName.press("Enter");
  await hub.getByLabel("Count type name: Power socket").waitFor();

  const customType = await page.evaluate(() =>
    window.__gridscalr.store.project.countTypes.find((entry) => entry.label === "Power socket"),
  );
  assert.ok(customType, "the custom count type should be stored in the project");
  assert.equal(customType.glyph, "fixture", "the selected glyph should be stored");
  await page.keyboard.press("Escape");
  await hub.waitFor({ state: "detached" });

  // Place two counts on a dedicated room so the quantity report is unambiguous.
  await page.keyboard.press("c");
  await page.locator(".context-tool", { hasText: "Count" }).waitFor();
  await page.getByRole("button", { name: /New measurement options/ }).click();
  const options = page.getByRole("dialog", { name: "New measurement options" });
  await options.waitFor();
  await options.getByLabel("Object type").selectOption(customType.id);
  await options.getByLabel("Room for new measurements").fill("Count test");
  await page.keyboard.press("Escape");
  await options.waitFor({ state: "detached" });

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
    await page.waitForTimeout(120);
  };
  await clickPage({ x: pageSize.width * 0.18, y: pageSize.height * 0.78 });
  await clickPage({ x: pageSize.width * 0.28, y: pageSize.height * 0.78 });

  const counts = await page.evaluate((typeId) => {
    const store = window.__gridscalr.store;
    return store.project.layers
      .filter((layer) => layer.kind === "measure")
      .flatMap((layer) =>
        layer.items
          .filter((item) => item.kind === "count" && item.countType === typeId)
          .map((item) => ({
            layerId: layer.id,
            itemId: item.id,
            room: item.room,
            quantity: item.countQuantity ?? 1,
          })),
      );
  }, customType.id);
  assert.equal(counts.length, 2, "two counts should be created with the custom type");
  assert.deepEqual(new Set(counts.map((entry) => entry.room)), new Set(["Count test"]));

  // Edit the first count to represent three pieces.
  await page.evaluate(
    (selection) => {
      window.__gridscalr.store.setSelection(selection);
    },
    { layerId: counts[0].layerId, itemId: counts[0].itemId },
  );
  await page.waitForTimeout(150);
  const pieces = page.getByLabel("Pieces represented by this count");
  await pieces.waitFor();
  assert.equal(await pieces.inputValue(), "1", "a new count starts with one piece");
  await pieces.fill("3");
  await pieces.press("Tab");
  await page.waitForTimeout(150);
  const quantity = await page.evaluate(
    (itemId) =>
      window.__gridscalr.store.project.layers
        .flatMap((layer) => layer.items)
        .find((item) => item.id === itemId)?.countQuantity,
    counts[0].itemId,
  );
  assert.equal(quantity, 3, "the Properties field should store three pieces");

  // Markups must show the custom type as the name and the quantity as the value.
  await page.keyboard.press("Control+l");
  const markups = page.locator(".markups-panel");
  await markups.waitFor({ state: "visible" });
  await markups.getByLabel("Filter markups by type").selectOption("measure");
  const firstRow = markups.locator(`[data-item-id="${counts[0].itemId}"]`);
  const secondRow = markups.locator(`[data-item-id="${counts[1].itemId}"]`);
  assert.match((await firstRow.locator(".markups-item-label").textContent()) ?? "", /Power socket/);
  assert.match((await firstRow.locator(".markups-value").textContent()) ?? "", /3 pcs/);
  assert.match(
    (await secondRow.locator(".markups-item-label").textContent()) ?? "",
    /Power socket/,
  );
  assert.match((await secondRow.locator(".markups-value").textContent()) ?? "", /1 pcs/);
  await page.keyboard.press("Control+l");
  await markups.waitFor({ state: "hidden" });

  // The quantity report must sum the pieces for the dedicated room.
  await page.keyboard.press("Control+Alt+q");
  const quantities = page.locator(".schedules-panel #takeoff-summary");
  await quantities.waitFor();
  const room = quantities.locator(".quantity-room").filter({ hasText: "Count test" });
  await room.waitFor();
  const countRow = room.locator(".quantity-row").filter({ hasText: /Count/ });
  await countRow.waitFor();
  assert.match(
    (await countRow.locator(".quantity-type-name").textContent()) ?? "",
    /Count · Power socket/,
    "the quantity row should name the count type",
  );
  const net = countRow.locator(".quantity-stat.is-net .quantity-stat-value");
  assert.equal((await net.textContent())?.trim(), "4", "the room should report 3 + 1 pieces");
  await page.keyboard.press("Control+Alt+s");
  await page.locator(".schedules-panel").waitFor({ state: "detached" });

  // Save the current count settings as a reusable preset and apply it again.
  await page.keyboard.press("c");
  await page.getByRole("button", { name: /New measurement options/ }).click();
  const presetOptions = page.getByRole("dialog", { name: "New measurement options" });
  await presetOptions.waitFor();
  await presetOptions.getByLabel("Object type").selectOption(customType.id);
  await presetOptions.getByLabel("Room for new measurements").fill("Count test");
  await presetOptions.getByLabel("Pieces per symbol").fill("2");
  await presetOptions.getByLabel("Pieces per symbol").press("Tab");
  await presetOptions.getByRole("button", { name: "Save preset" }).click();
  await page.waitForTimeout(150);
  const preset = await page.evaluate(() => window.__gridscalr.store.project.countPresets[0]);
  assert.ok(preset, "saving the current count settings should create a preset");
  assert.equal(preset.quantity, 2);
  await presetOptions.getByLabel("Object type").selectOption("other");
  await presetOptions.getByLabel("Count preset").selectOption(preset.id);
  const applied = await page.evaluate(() => ({
    type: window.__gridscalr.store.ui.measureCountType,
    quantity: window.__gridscalr.store.ui.measureCountQuantity,
  }));
  assert.deepEqual(applied, { type: customType.id, quantity: 2 });
  await page.keyboard.press("Escape");
  await presetOptions.waitFor({ state: "detached" });

  assert.deepEqual(pageErrors, [], "the count workflow should not raise page errors");
  await waitForApp(page);
  await waitForToastsGone(page);
  console.log(
    "Count workflow passed: custom type, two placements, 3 + 1 pcs, Markups and quantities.",
  );
} finally {
  await page?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  await vite?.stop();
}
