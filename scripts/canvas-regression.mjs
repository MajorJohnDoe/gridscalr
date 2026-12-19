import assert from "node:assert/strict";
import {
  launchBrowser,
  openDemoProject,
  seedToolChest,
  startVite,
  waitForApp,
} from "./ui-harness.mjs";

const port = Number(process.env.GRIDSCALR_CANVAS_TEST_PORT ?? 1431);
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
  await page.evaluate(() => {
    // Keep the synthetic gestures independent of ink that happens to be near
    // the test points. The setting is part of the project, not history.
    window.__gridscalr.store.project.settings.snapToGeometry = false;
  });
  const canvasBox = await page.locator("#canvas-interaction").boundingBox();
  assert.ok(canvasBox, "the canvas interaction surface should exist");

  const screenPoint = async (point) =>
    page.evaluate((value) => window.__gridscalr.canvas.pageToScreen(value), point);
  const mousePoint = async (point) => {
    const local = await screenPoint(point);
    return { x: canvasBox.x + local.x, y: canvasBox.y + local.y };
  };
  const clickPage = async (point) => {
    const target = await mousePoint(point);
    await page.mouse.click(target.x, target.y);
    await page.waitForTimeout(80);
  };
  const dragScreen = async (start, end, steps = 8) => {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (let index = 1; index <= steps; index += 1) {
      await page.mouse.move(
        start.x + ((end.x - start.x) * index) / steps,
        start.y + ((end.y - start.y) * index) / steps,
      );
    }
    await page.mouse.up();
    await page.waitForTimeout(100);
  };
  const dragPage = async (start, end) => {
    await dragScreen(await mousePoint(start), await mousePoint(end));
  };
  const dragPageWithShift = async (start, end) => {
    await page.keyboard.down("Shift");
    try {
      await dragScreen(await mousePoint(start), await mousePoint(end));
    } finally {
      await page.keyboard.up("Shift");
    }
  };
  const itemIds = async () =>
    page.evaluate(() =>
      window.__gridscalr.store.project.layers.flatMap((layer) =>
        layer.items.map((item) => item.id),
      ),
    );
  const itemById = async (id) =>
    page.evaluate((itemId) => {
      for (const layer of window.__gridscalr.store.project.layers) {
        const item = layer.items.find((entry) => entry.id === itemId);
        if (item)
          return {
            ...item,
            layerId: layer.id,
            layerVisible: layer.visible,
            layerLocked: layer.locked,
          };
      }
      return null;
    }, id);
  const selectItem = async (id) => {
    await page.evaluate((itemId) => {
      for (const layer of window.__gridscalr.store.project.layers) {
        if (layer.items.some((item) => item.id === itemId)) {
          window.__gridscalr.store.setSelection({ layerId: layer.id, itemId });
          return;
        }
      }
    }, id);
    await page.waitForTimeout(80);
  };
  const handlesFor = async (id) =>
    page.evaluate((itemId) => window.__gridscalr.canvas.selectionHandles(itemId), id);
  const closeDialog = async () => {
    const dialog = page.getByRole("dialog");
    if ((await dialog.count()) === 0) return;
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
  };

  // 1. Length: real pointer clicks, finish with Enter, then undo.
  const beforeLength = await itemIds();
  await page.keyboard.press("l");
  await clickPage({ x: 200, y: 300 });
  await clickPage({ x: 400, y: 300 });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(120);
  const afterLength = await itemIds();
  const lengthId = afterLength.find((id) => !beforeLength.includes(id));
  assert.ok(lengthId, "a new length item should be created");
  const length = await itemById(lengthId);
  assert.equal(length.kind, "length");
  assert.equal(length.points.length, 2);
  assert.ok(Math.abs(length.points[0].x - 200) < 2 && Math.abs(length.points[1].x - 400) < 2);
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(120);
  assert.equal(await itemById(lengthId), null, "undo should remove the new length");

  // 2. Quick rectangle area and vertex editing.
  await page.evaluate(() => {
    window.__gridscalr.store.ui.measureAreaShape = "rectangle";
  });
  await page.keyboard.press("a");
  await dragPage({ x: 500, y: 200 }, { x: 620, y: 320 });
  const afterArea = await itemIds();
  const areaId = afterArea.find((id) => !beforeLength.includes(id) && !afterLength.includes(id));
  assert.ok(areaId, "a new area item should be created");
  const area = await itemById(areaId);
  assert.equal(area.kind, "area");
  assert.equal(area.areaShape, "rectangle");
  assert.equal(area.points.length, 2);
  await page.keyboard.press("v");
  await selectItem(areaId);
  const areaHandles = await handlesFor(areaId);
  const areaVertex = areaHandles?.filter((handle) => handle.role === "vertex")[1];
  assert.ok(areaVertex, "the selected area should expose vertex handles");
  await dragScreen(
    { x: canvasBox.x + areaVertex.point.x, y: canvasBox.y + areaVertex.point.y },
    {
      x: canvasBox.x + areaVertex.point.x + 30,
      y: canvasBox.y + areaVertex.point.y + 20,
    },
  );
  const editedArea = await itemById(areaId);
  assert.ok(
    editedArea.points[1].x > area.points[1].x + 5 && editedArea.points[1].y > area.points[1].y + 5,
    "dragging a vertex should edit the quick area",
  );

  // 2b. Switch the Area tool to Deduct in the measurement flyout and draw.
  await page.keyboard.press("a");
  await page.getByRole("button", { name: /New measurement options/ }).click();
  const areaOptions = page.getByRole("dialog", { name: "New measurement options" });
  await areaOptions.waitFor();
  await areaOptions.getByLabel("Area mode").selectOption("subtract");
  await page.keyboard.press("Escape");
  await areaOptions.waitFor({ state: "detached" });
  await dragPage({ x: 540, y: 240 }, { x: 580, y: 280 });
  const afterDeduct = await itemIds();
  const deductionId = afterDeduct.find(
    (id) => !afterArea.includes(id) && !afterLength.includes(id) && id !== areaId,
  );
  assert.ok(deductionId, "a deduction area should be created");
  const deduction = await itemById(deductionId);
  assert.equal(deduction.kind, "area");
  assert.equal(deduction.areaMode, "subtract");
  await page.getByRole("button", { name: /New measurement options/ }).click();
  const resetOptions = page.getByRole("dialog", { name: "New measurement options" });
  await resetOptions.waitFor();
  await resetOptions.getByLabel("Area mode").selectOption("add");
  await page.keyboard.press("Escape");
  await resetOptions.waitFor({ state: "detached" });

  // 3. Draw a rectangle, resize its south-east box handle and rotate it.
  await page.keyboard.press("r");
  await dragPage({ x: 700, y: 180 }, { x: 760, y: 240 });
  const rectIds = await itemIds();
  const rectId = rectIds.find((id) => !afterArea.includes(id) && id !== areaId);
  assert.ok(rectId, "a new rectangle item should be created");
  const rectangle = await itemById(rectId);
  assert.equal(rectangle.kind, "rect");
  await page.keyboard.press("v");
  await selectItem(rectId);
  const rectHandles = await handlesFor(rectId);
  const seHandle = rectHandles?.find((handle) => handle.role === "se");
  assert.ok(seHandle, "the selected rectangle should expose a south-east handle");
  const rectBefore = { ...rectangle };
  await dragScreen(
    { x: canvasBox.x + seHandle.point.x, y: canvasBox.y + seHandle.point.y },
    {
      x: canvasBox.x + seHandle.point.x + 25,
      y: canvasBox.y + seHandle.point.y + 15,
    },
  );
  const resized = await itemById(rectId);
  assert.notDeepEqual(
    resized.points,
    rectBefore.points,
    "dragging a box handle should resize the rectangle",
  );
  const rotate = (await handlesFor(rectId))?.find((handle) => handle.role === "rotate");
  assert.ok(rotate, "the selected rectangle should expose a rotation handle");
  await dragScreen(
    { x: canvasBox.x + rotate.point.x, y: canvasBox.y + rotate.point.y },
    { x: canvasBox.x + rotate.point.x + 60, y: canvasBox.y + rotate.point.y + 30 },
  );
  const rotatedRect = await itemById(rectId);
  assert.notEqual(
    rotatedRect.rotation,
    rectBefore.rotation,
    "dragging the rotation handle should rotate the rectangle",
  );

  // 3b. Stamps and symbols resize from their corner handles.
  const savedView = await page.evaluate(() => ({
    zoom: window.__gridscalr.store.ui.zoom,
    panX: window.__gridscalr.store.ui.panX,
    panY: window.__gridscalr.store.ui.panY,
  }));
  const centerOn = async (point) => {
    await page.evaluate((target) => {
      const canvas = document.querySelector("#canvas-interaction");
      const zoom = 2;
      window.__gridscalr.store.setView(
        zoom,
        canvas.clientWidth / 2 - target.x * zoom,
        canvas.clientHeight / 2 - target.y * zoom,
      );
    }, point);
    await page.waitForTimeout(120);
  };

  await page.keyboard.press("v");
  await centerOn({ x: 725, y: 374 });
  await selectItem("item_stamp_inspected");
  const stampHandles = await handlesFor("item_stamp_inspected");
  const stampSe = stampHandles?.find((handle) => handle.role === "se");
  assert.ok(stampSe, "the selected stamp should expose a south-east handle");
  const stampBefore = await itemById("item_stamp_inspected");
  await dragScreen(
    { x: canvasBox.x + stampSe.point.x, y: canvasBox.y + stampSe.point.y },
    { x: canvasBox.x + stampSe.point.x + 40, y: canvasBox.y + stampSe.point.y + 30 },
  );
  const stampAfter = await itemById("item_stamp_inspected");
  assert.ok(
    stampAfter.fontSize > stampBefore.fontSize,
    "dragging the stamp corner should grow the plate",
  );

  await centerOn({ x: 824, y: 646 });
  await selectItem("item_symbol_exit");
  const symbolHandles = await handlesFor("item_symbol_exit");
  assert.deepEqual(
    symbolHandles.filter((handle) => handle.role !== "rotate").map((handle) => handle.role),
    ["nw", "ne", "se", "sw"],
    "a symbol should expose four corner handles",
  );
  const symbolSe = symbolHandles.find((handle) => handle.role === "se");
  assert.ok(symbolSe, "the selected symbol should expose a south-east handle");
  await dragScreen(
    { x: canvasBox.x + symbolSe.point.x, y: canvasBox.y + symbolSe.point.y },
    { x: canvasBox.x + symbolSe.point.x + 36, y: canvasBox.y + symbolSe.point.y + 36 },
  );
  const symbolAfter = await itemById("item_symbol_exit");
  assert.ok(
    (symbolAfter.symbolSize ?? 24) > 24,
    "dragging the symbol corner should grow the plate",
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(150);
  const symbolUndone = await itemById("item_symbol_exit");
  assert.equal(symbolUndone.symbolSize ?? 24, 24, "the symbol resize should be one undo step");

  // Restore the view so the following gestures keep their original framing.
  await page.evaluate((view) => {
    window.__gridscalr.store.setView(view.zoom, view.panX, view.panY);
  }, savedView);
  await page.waitForTimeout(120);

  // 4. Rotate an existing text object from its rotation handle.
  await page.keyboard.press("v");
  await selectItem("item_text_hatch");
  const textHandles = await handlesFor("item_text_hatch");
  const rotateHandle = textHandles?.find((handle) => handle.role === "rotate");
  assert.ok(rotateHandle, "the selected text should expose a rotation handle");
  const textBefore = await itemById("item_text_hatch");
  await dragScreen(
    { x: canvasBox.x + rotateHandle.point.x, y: canvasBox.y + rotateHandle.point.y },
    { x: canvasBox.x + rotateHandle.point.x + 70, y: canvasBox.y + rotateHandle.point.y + 35 },
  );
  const textAfter = await itemById("item_text_hatch");
  assert.notEqual(
    textAfter.rotation,
    textBefore.rotation,
    "dragging the rotation handle should rotate the text",
  );

  // 5. Text editor: create, commit with Enter, then cancel a second edit.
  await page.keyboard.press("v");
  const beforeText = await itemIds();
  await page.keyboard.press("t");
  await clickPage({ x: 260, y: 500 });
  const editor = page.locator(".canvas-text-editor-input");
  await editor.waitFor();
  await editor.fill("Canvas regression note");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(120);
  const afterText = await itemIds();
  const textId = afterText.find((id) => !beforeText.includes(id));
  assert.ok(textId, "the text editor should create an item");
  assert.equal((await itemById(textId)).text, "Canvas regression note");

  await page.keyboard.press("t");
  await clickPage({ x: 300, y: 500 });
  await page.locator(".canvas-text-editor-input").waitFor();
  await page.locator(".canvas-text-editor-input").fill("Should be cancelled");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(
    (await itemIds()).filter((id) => !afterText.includes(id)).length,
    0,
    "Escape should cancel text creation",
  );

  // 6. Measurement-label dragging and editing.
  await page.keyboard.press("v");
  await selectItem("item_floor_living");
  const draggableLabel = await page.evaluate(() =>
    window.__gridscalr.canvas.labelScreenPoint("item_floor_living"),
  );
  assert.ok(draggableLabel, "the measurement label should have a screen position");
  await dragScreen(
    { x: canvasBox.x + draggableLabel.x, y: canvasBox.y + draggableLabel.y },
    { x: canvasBox.x + draggableLabel.x + 70, y: canvasBox.y + draggableLabel.y + 45 },
  );
  const movedLabel = await itemById("item_floor_living");
  assert.ok(
    movedLabel.labelOffset &&
      Math.abs(movedLabel.labelOffset.x) > 10 &&
      Math.abs(movedLabel.labelOffset.y) > 10,
    "dragging a measurement label should store a manual offset",
  );
  const movedLabelPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.labelScreenPoint("item_floor_living"),
  );
  assert.ok(movedLabelPoint, "the moved measurement label should have a screen position");
  await page.mouse.click(canvasBox.x + movedLabelPoint.x, canvasBox.y + movedLabelPoint.y, {
    button: "right",
  });
  const labelMenu = page.locator(".popover:not(.popover-submenu)").first();
  await labelMenu.waitFor();
  await labelMenu.getByRole("button", { name: /Choose connection point/ }).click();
  await clickPage({ x: 240, y: 48 });
  const connected = await itemById("item_floor_living");
  assert.ok(
    connected.labelAnchor &&
      Math.abs(connected.labelAnchor.x - 240) < 2 &&
      Math.abs(connected.labelAnchor.y - 48) < 2,
    "choosing a connection point should store it on the measurement",
  );
  const connectedLabelPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.labelScreenPoint("item_floor_living"),
  );
  assert.ok(connectedLabelPoint, "the connected label should have a screen position");
  await page.mouse.click(canvasBox.x + connectedLabelPoint.x, canvasBox.y + connectedLabelPoint.y, {
    button: "right",
  });
  await labelMenu.waitFor();
  await labelMenu.getByRole("button", { name: /Reset label position/ }).click();
  const resetLabel = await itemById("item_floor_living");
  assert.equal(resetLabel.labelOffset, undefined);
  assert.equal(resetLabel.labelAnchor, undefined);

  const labelPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.labelScreenPoint("item_floor_living"),
  );
  assert.ok(labelPoint, "the measurement label should have a screen position");
  await page.mouse.dblclick(canvasBox.x + labelPoint.x, canvasBox.y + labelPoint.y);
  const labelEditor = page.locator(".canvas-label-editor-input");
  await labelEditor.waitFor();
  await labelEditor.fill("QA living");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.equal((await itemById("item_floor_living")).label, "QA living");

  // 6b. Measurement labels resize from their corner handle and reset to the
  // project size. The stored size is paper-space, so export uses it too.
  await page.keyboard.press("v");
  await selectItem("item_floor_living");
  const resizeLabelPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.labelResizeScreenPoint("item_floor_living"),
  );
  assert.ok(resizeLabelPoint, "the measurement label should have a resize handle");
  const sizeBeforeDrag = (await itemById("item_floor_living")).labelSize ?? 6;
  await dragScreen(
    {
      x: canvasBox.x + resizeLabelPoint.x,
      y: canvasBox.y + resizeLabelPoint.y,
    },
    {
      x: canvasBox.x + resizeLabelPoint.x + 48,
      y: canvasBox.y + resizeLabelPoint.y + 36,
    },
  );
  const resizedLabel = await itemById("item_floor_living");
  assert.ok(
    resizedLabel.labelSize > sizeBeforeDrag,
    "dragging the label corner should increase its paper-space size",
  );
  await page.getByRole("tab", { name: /Appearance/ }).click();
  await page.getByRole("button", { name: "Reset label size" }).click();
  assert.equal(
    (await itemById("item_floor_living")).labelSize,
    undefined,
    "Reset label size should remove the per-measurement override",
  );

  // 6c. Lock the label inside the area, then drag it out again.
  const fitLabelPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.labelScreenPoint("item_floor_living"),
  );
  assert.ok(fitLabelPoint, "the measurement label should have a screen position");
  await page.mouse.click(canvasBox.x + fitLabelPoint.x, canvasBox.y + fitLabelPoint.y, {
    button: "right",
  });
  const fitMenu = page.locator(".popover:not(.popover-submenu)").first();
  await fitMenu.waitFor();
  await fitMenu.getByRole("button", { name: /Lock inside area/ }).click();
  const fitSubmenu = page.locator(".popover-submenu");
  await fitSubmenu.waitFor();
  await fitSubmenu.getByRole("button", { name: /^Top left$/ }).click();
  const fitted = await itemById("item_floor_living");
  assert.equal(fitted.labelFit, "top-left", "the label should be locked inside the area");

  const fittedPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.labelScreenPoint("item_floor_living"),
  );
  await dragScreen(
    { x: canvasBox.x + fittedPoint.x, y: canvasBox.y + fittedPoint.y },
    { x: canvasBox.x + fittedPoint.x + 70, y: canvasBox.y + fittedPoint.y + 45 },
  );
  const released = await itemById("item_floor_living");
  assert.equal(released.labelFit, undefined, "dragging the label should release the lock");
  assert.ok(released.labelOffset, "the released label should keep a manual offset");
  assert.ok(
    released.labelSize === undefined || (released.labelSize >= 4 && released.labelSize <= 6),
    "the released label should keep the fitted paper-space size",
  );

  // 7. Callout text editor.
  await page.keyboard.press("v");
  await selectItem("item_callout_window");
  const calloutPoint = await page.evaluate(() =>
    window.__gridscalr.canvas.annotationScreenPoint("item_callout_window"),
  );
  assert.ok(calloutPoint, "the callout text box should have a screen position");
  await page.mouse.dblclick(canvasBox.x + calloutPoint.x, canvasBox.y + calloutPoint.y);
  const calloutEditor = page.locator(".canvas-text-editor-input");
  await calloutEditor.waitFor();
  await calloutEditor.fill("QA callout");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.equal((await itemById("item_callout_window")).text, "QA callout");

  // 7b. Length line style: dashed measurement lines.
  await page.keyboard.press("v");
  await selectItem("item_wall_partition");
  await page.getByRole("tab", { name: /Appearance/ }).click();
  await page.getByLabel("Measurement line style").selectOption("dashed");
  assert.equal(
    (await itemById("item_wall_partition")).lineStyle,
    "dashed",
    "the Properties line style should mark the length as dashed",
  );

  // 7c. Shift constrains a line even when the pointer starts on an existing line.
  await page.keyboard.press("i");
  await dragPageWithShift({ x: 60, y: 80 }, { x: 180, y: 100 });
  const shiftedLine = await page.evaluate(() => {
    const selection = window.__gridscalr.store.ui.selection[0];
    return window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === selection?.itemId);
  });
  assert.equal(shiftedLine?.kind, "line");
  assert.ok(
    Math.abs(shiftedLine.points[1].y - shiftedLine.points[0].y) < 0.5,
    "Shift should make a new line horizontal",
  );

  await page.evaluate(() => {
    window.__gridscalr.store.project.settings.snapToGeometry = true;
    window.__gridscalr.store.emit("change");
  });
  await page.keyboard.press("i");
  await dragPageWithShift({ x: 120, y: 220 }, { x: 240, y: 220 });
  await page.keyboard.press("i");
  await dragPageWithShift({ x: 180, y: 220 }, { x: 190, y: 140 });
  const snappedShiftLine = await page.evaluate(() => {
    const selection = window.__gridscalr.store.ui.selection[0];
    return window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === selection?.itemId);
  });
  assert.equal(snappedShiftLine?.kind, "line");
  assert.ok(
    Math.abs(snappedShiftLine.points[1].x - snappedShiftLine.points[0].x) < 0.5,
    "Shift should ignore the segment snap and keep the line vertical",
  );

  // 7d. Hover snap markers and diagonal pipe connections.
  const placedSymbols = await page.evaluate(() => {
    const store = window.__gridscalr.store;
    const now = new Date().toISOString();
    store.mutate((project) => {
      const layer = project.layers.find((entry) => entry.kind === "draw");
      const pageId = project.pages[0].id;
      layer.items.push(
        {
          id: "item_snap_fan",
          pageId,
          kind: "symbol",
          points: [{ x: 950, y: 220 }],
          color: "#111111",
          strokeWidth: 1.4,
          symbolId: "schematic.fan",
          symbolSize: 40,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "item_snap_sensor",
          pageId,
          kind: "symbol",
          points: [{ x: 1000, y: 320 }],
          color: "#111111",
          strokeWidth: 1.4,
          symbolId: "schematic.sensor",
          symbolSize: 40,
          createdAt: now,
          updatedAt: now,
        },
      );
    }, "change");
    return { fan: "item_snap_fan", sensor: "item_snap_sensor" };
  });
  const symbolScale = 40 / 64;
  const fanPort = { x: 950 + (49 - 32) * symbolScale, y: 220 };
  const sensorPort = { x: 1000, y: 320 + (58 - 32) * symbolScale };

  await page.evaluate(() => window.__gridscalr.store.setTool("line"));
  const fanPortScreen = await mousePoint(fanPort);
  await page.mouse.move(fanPortScreen.x, fanPortScreen.y);
  await page.waitForTimeout(60);
  const hoveredPort = await page.evaluate(() => window.__gridscalr.canvas.snapTarget());
  assert.equal(
    hoveredPort?.kind,
    "endpoint",
    "hovering a symbol port should show an endpoint marker",
  );
  assert.ok(
    Math.abs(hoveredPort.point.x - fanPort.x) < 0.01 &&
      Math.abs(hoveredPort.point.y - fanPort.y) < 0.01,
    "the hover marker should sit on the symbol port",
  );

  const emptyScreen = await mousePoint({ x: 850, y: 420 });
  await page.mouse.move(emptyScreen.x, emptyScreen.y);
  await page.waitForTimeout(60);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.canvas.snapTarget()),
    null,
    "empty space should not show a snap marker",
  );

  await page.evaluate(() => window.__gridscalr.store.setTool("polyline"));
  const beforePipe = await itemIds();
  const fanPortClick = await mousePoint(fanPort);
  await page.mouse.click(fanPortClick.x, fanPortClick.y);
  await page.waitForTimeout(80);
  const sensorPortScreen = await mousePoint(sensorPort);
  await page.mouse.move(sensorPortScreen.x, sensorPortScreen.y);
  await page.waitForTimeout(60);
  const hoveredPipePort = await page.evaluate(() => window.__gridscalr.canvas.snapTarget());
  assert.equal(hoveredPipePort?.kind, "endpoint", "a pipe should target the diagonal symbol port");
  await page.mouse.click(sensorPortScreen.x, sensorPortScreen.y);
  await page.waitForTimeout(80);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(120);
  const afterPipe = await itemIds();
  const pipeId = afterPipe.find((id) => !beforePipe.includes(id));
  assert.ok(pipeId, "clicking two symbol ports should create a pipe");
  const pipe = await itemById(pipeId);
  assert.equal(pipe.kind, "polyline");
  assert.ok(
    Math.abs(pipe.points[0].x - fanPort.x) < 0.01 && Math.abs(pipe.points[0].y - fanPort.y) < 0.01,
    "the pipe should start exactly on the fan port",
  );
  assert.ok(
    Math.abs(pipe.points[1].x - sensorPort.x) < 0.01 &&
      Math.abs(pipe.points[1].y - sensorPort.y) < 0.01,
    "the pipe should end on the diagonal sensor port instead of the orthogonal projection",
  );

  await page.evaluate(
    ({ ids }) => {
      const store = window.__gridscalr.store;
      store.mutate((project) => {
        for (const layer of project.layers) {
          layer.items = layer.items.filter((item) => !ids.includes(item.id));
        }
      }, "change");
      store.clearSelection();
    },
    { ids: [placedSymbols.fan, placedSymbols.sensor, pipeId] },
  );
  await page.waitForTimeout(80);
  await page.keyboard.press("v");

  // 8. Hidden and locked items stay out of hit testing.
  await page.keyboard.press("v");
  await page.evaluate(() => {
    const layer = window.__gridscalr.store.project.layers.find((entry) => entry.kind === "measure");
    if (layer) layer.visible = false;
    window.__gridscalr.store.clearSelection();
    window.__gridscalr.store.emit("change");
  });
  await clickPage({ x: 600, y: 300 });
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.ui.selection.length),
    0,
    "a hidden layer must not be hit-tested",
  );
  await page.evaluate(() => {
    const layer = window.__gridscalr.store.project.layers.find((entry) => entry.kind === "measure");
    if (layer) layer.visible = true;
    window.__gridscalr.store.emit("change");
  });
  await selectItem("item_floor_living");
  const lockedBefore = await itemById("item_floor_living");
  await page.evaluate(() => {
    for (const layer of window.__gridscalr.store.project.layers) {
      const item = layer.items.find((entry) => entry.id === "item_floor_living");
      if (item) item.locked = true;
    }
    window.__gridscalr.store.emit("change");
  });
  await dragPage({ x: 600, y: 300 }, { x: 640, y: 340 });
  const lockedAfter = await itemById("item_floor_living");
  assert.deepEqual(
    lockedAfter.points,
    lockedBefore.points,
    "a locked item must not be moved by a canvas drag",
  );

  // 9. Crop mode: draw an area, confirm, and close the reopened export dialog.
  await page.evaluate(() => {
    for (const layer of window.__gridscalr.store.project.layers) {
      const item = layer.items.find((entry) => entry.id === "item_floor_living");
      if (item) item.locked = false;
    }
    window.__gridscalr.store.emit("change");
  });
  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /^Export/ }).click();
  await page.getByRole("menuitem", { name: "Drawing PDF…" }).click();
  const exportDialog = page.getByRole("dialog");
  await exportDialog.waitFor();
  await exportDialog.getByText("Selected area (crop)", { exact: true }).click();
  await exportDialog.getByRole("button", { name: "Draw area…" }).click();
  await exportDialog.waitFor({ state: "detached" });
  await dragPage({ x: 100, y: 100 }, { x: 500, y: 400 });
  await page.keyboard.press("Enter");
  await exportDialog.waitFor();
  await page.getByText(/Same relative area on every selected page/).waitFor();
  await closeDialog();

  // 10. Split view: the reference pane mirrors the view and stays read-only.
  await page.keyboard.press("Control+Shift+2");
  await waitForApp(page);
  const reference = page.locator(".canvas-reference");
  assert.equal(await reference.isVisible(), true, "the reference pane should open");
  const referenceBox = await reference.boundingBox();
  assert.ok(referenceBox && referenceBox.width > 200, "the reference pane should have a width");
  const referencePixels = await page.evaluate(
    () => document.querySelector("#reference-pdf")?.toDataURL().length ?? 0,
  );
  assert.ok(referencePixels > 1000, "the reference pane should render the page");
  // A split-view pan must reuse a raster in the reference pane, not redraw its
  // items on every pointer move (F-147). The paint counters are cumulative.
  const referencePaintsBefore = await page.evaluate(() =>
    window.__gridscalr.app.reference.view.getTestApi().gesturePaintCount(),
  );
  const primaryPaintsBefore = await page.evaluate(() =>
    window.__gridscalr.canvas.gesturePaintCount(),
  );
  const primaryBox = await page.locator("#canvas-interaction").boundingBox();
  assert.ok(primaryBox, "the primary canvas should still have a box in split view");
  await page.mouse.move(primaryBox.x + primaryBox.width / 2, primaryBox.y + primaryBox.height / 2);
  await page.mouse.down({ button: "middle" });
  for (let step = 1; step <= 6; step += 1) {
    await page.mouse.move(
      primaryBox.x + primaryBox.width / 2 + step * 8,
      primaryBox.y + primaryBox.height / 2 + step * 4,
    );
  }
  const gestureDuringPan = await page.evaluate(() => ({
    primary: window.__gridscalr.canvas.gestureActive(),
    reference: window.__gridscalr.app.reference.view.getTestApi().gestureActive(),
  }));
  await page.mouse.up({ button: "middle" });
  await page.waitForTimeout(150);
  const paintsAfter = await page.evaluate(() => ({
    primary: window.__gridscalr.canvas.gesturePaintCount(),
    reference: window.__gridscalr.app.reference.view.getTestApi().gesturePaintCount(),
    referenceActive: window.__gridscalr.app.reference.view.getTestApi().gestureActive(),
  }));
  assert.equal(gestureDuringPan.primary, true, "the primary should be in a gesture mid-pan");
  assert.equal(gestureDuringPan.reference, true, "the reference pane should follow the gesture");
  assert.ok(
    paintsAfter.primary > primaryPaintsBefore,
    "the primary should paint from its gesture raster during the pan",
  );
  assert.ok(
    paintsAfter.reference > referencePaintsBefore,
    "the reference pane should paint from its gesture raster during a split-view pan",
  );
  assert.equal(paintsAfter.referenceActive, false, "the reference gesture should settle");
  const zoomBeforeReferenceWheel = await page.evaluate(() => window.__gridscalr.store.ui.zoom);
  await page.mouse.move(referenceBox.x + referenceBox.width / 2, referenceBox.y + 200);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(250);
  assert.ok(
    (await page.evaluate(() => window.__gridscalr.store.ui.zoom)) > zoomBeforeReferenceWheel,
    "wheeling over the reference pane should zoom the primary view",
  );
  const divider = await page.locator(".canvas-split-resizer").boundingBox();
  assert.ok(divider, "the split divider should exist");
  await dragScreen(
    { x: divider.x + 2, y: divider.y + 120 },
    { x: divider.x - 100, y: divider.y + 120 },
  );
  const resizedReference = await reference.boundingBox();
  assert.ok(
    resizedReference && resizedReference.width > referenceBox.width + 60,
    "dragging the divider should widen the reference pane",
  );
  await page.keyboard.press("Control+Shift+2");
  await page.waitForTimeout(150);
  assert.equal(await reference.isVisible(), false, "the reference pane should close");

  // 11. Radius, diameter and arc measurements.
  const beforeCurves = await itemIds();
  await page.keyboard.press("q");
  await clickPage({ x: 700, y: 250 });
  await clickPage({ x: 760, y: 250 });
  const radiusId = (await itemIds()).find((id) => !beforeCurves.includes(id));
  assert.ok(radiusId, "a radius measurement should be created");
  assert.equal((await itemById(radiusId)).kind, "radius");

  const beforeDiameter = await itemIds();
  await page.keyboard.press("w");
  await clickPage({ x: 700, y: 350 });
  await clickPage({ x: 740, y: 350 });
  const diameterId = (await itemIds()).find((id) => !beforeDiameter.includes(id));
  assert.ok(diameterId, "a diameter measurement should be created");
  assert.equal((await itemById(diameterId)).kind, "diameter");

  const beforeArc = await itemIds();
  await page.keyboard.press("z");
  await clickPage({ x: 650, y: 450 });
  await clickPage({ x: 700, y: 400 });
  await clickPage({ x: 750, y: 450 });
  const arcId = (await itemIds()).find((id) => !beforeArc.includes(id));
  assert.ok(arcId, "an arc measurement should be created");
  assert.equal((await itemById(arcId)).kind, "arc");

  // 12. Angle, slope and volume measurements.
  const beforeAngle = await itemIds();
  await page.keyboard.press("e");
  await clickPage({ x: 700, y: 500 });
  await clickPage({ x: 740, y: 500 });
  await clickPage({ x: 740, y: 540 });
  const angleId = (await itemIds()).find((id) => !beforeAngle.includes(id));
  assert.ok(angleId, "an angle measurement should be created");
  assert.equal((await itemById(angleId)).kind, "angle");

  const beforeSlope = await itemIds();
  await page.keyboard.press("j");
  await clickPage({ x: 600, y: 600 });
  await clickPage({ x: 700, y: 620 });
  const slopeId = (await itemIds()).find((id) => !beforeSlope.includes(id));
  assert.ok(slopeId, "a slope measurement should be created");
  assert.equal((await itemById(slopeId)).kind, "slope");

  const beforeVolume = await itemIds();
  await page.keyboard.press("m");
  await clickPage({ x: 600, y: 700 });
  await clickPage({ x: 700, y: 700 });
  await clickPage({ x: 700, y: 780 });
  await clickPage({ x: 600, y: 780 });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(120);
  const volumeDepth = page.getByRole("dialog").getByLabel("Volume depth");
  await volumeDepth.waitFor();
  await volumeDepth.fill("2.5");
  await page.getByRole("dialog").getByRole("button", { name: "Apply" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  const volumeId = (await itemIds()).find((id) => !beforeVolume.includes(id));
  assert.ok(volumeId, "a volume measurement should be created");
  const volume = await itemById(volumeId);
  assert.equal(volume.kind, "volume");
  assert.equal(volume.depth, 2.5);

  // Double-clicking the volume asks for a new depth.
  await page.keyboard.press("v");
  const volumeCenter = await mousePoint({ x: 650, y: 740 });
  await page.mouse.dblclick(volumeCenter.x, volumeCenter.y);
  const editDepth = page.getByRole("dialog").getByLabel("Volume depth");
  await editDepth.waitFor();
  await editDepth.fill("3.2");
  await page.getByRole("dialog").getByRole("button", { name: "Apply" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  assert.equal((await itemById(volumeId)).depth, 3.2);

  // 13. The 30 s source check must not interrupt an edit in Properties.
  await selectItem(volumeId);
  await page.getByRole("tab", { name: /Measurement & quantities/ }).click();
  const labelInput = page.locator("#selection-label-input");
  await labelInput.waitFor();
  await labelInput.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("AHU-01");
  const readLabelField = () =>
    page.evaluate(() => {
      const input = document.getElementById("selection-label-input");
      return {
        focused: document.activeElement === input,
        value: input?.value ?? null,
        start: input?.selectionStart ?? null,
        end: input?.selectionEnd ?? null,
        marked: input?.dataset.regressionMarker === "keep",
      };
    });
  // The marker proves whether the shell replaced the field or left it alone.
  await page.evaluate(() => {
    const input = document.getElementById("selection-label-input");
    input.dataset.regressionMarker = "keep";
    input.setSelectionRange(3, 3);
  });
  await page.evaluate(() => window.__gridscalr.store.emit("save"));
  await page.waitForTimeout(150);
  const afterBackgroundRender = await readLabelField();
  assert.equal(afterBackgroundRender.focused, true, "a background save must not move focus");
  assert.equal(
    afterBackgroundRender.value,
    "AHU-01",
    "a background save must not change the value",
  );
  assert.equal(afterBackgroundRender.start, 3, "a background save must not reset the caret");
  assert.equal(afterBackgroundRender.end, 3, "a background save must not reset the caret");
  assert.equal(
    afterBackgroundRender.marked,
    true,
    "a background save must not replace the focused field",
  );

  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  const afterEnter = await readLabelField();
  assert.equal(afterEnter.focused, true, "Enter must keep focus in the Properties field");
  assert.equal(afterEnter.value, "AHU-01", "Enter must keep the typed value");
  assert.equal(afterEnter.start, 3, "Enter must keep the caret");
  assert.equal(afterEnter.end, 3, "Enter must keep the caret");
  assert.equal(
    await page.evaluate((id) => {
      for (const layer of window.__gridscalr.store.project.layers) {
        const item = layer.items.find((entry) => entry.id === id);
        if (item) return item.label ?? null;
      }
      return null;
    }, volumeId),
    "AHU-01",
    "Enter must commit the label",
  );

  // Leaving the field releases the deferred background render without errors.
  await page.keyboard.press("Tab");
  await page.waitForTimeout(200);
  assert.equal(
    (await readLabelField()).value,
    "AHU-01",
    "the deferred render must keep the committed label",
  );

  await waitForApp(page);

  // 14. Tool Chest image tool: pointer ghost, temporary override, placement and undo.
  await page.keyboard.press("Escape");
  await page.keyboard.press("v");
  await seedToolChest(page);
  await page.locator("[data-toolchest-btn]").click();
  await page.locator(".toolchest-panel").waitFor();
  await page.locator(".toolchest-tile").first().click();
  await page.waitForTimeout(120);
  const beforeImage = await itemIds();
  const ghostPoint = await mousePoint({ x: 320, y: 320 });
  await page.mouse.move(ghostPoint.x, ghostPoint.y);
  await page.waitForTimeout(120);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.canvas.draftKind()),
    "toolChestImage",
    "the armed image tool should show an image ghost",
  );
  const rotationInput = page.locator(".toolchest-image-override input").first();
  await rotationInput.fill("45");
  await rotationInput.dispatchEvent("change");
  await clickPage({ x: 320, y: 320 });
  const imageId = (await itemIds()).find((id) => !beforeImage.includes(id));
  assert.ok(imageId, "the armed image tool should place an image item");
  const placedImage = await itemById(imageId);
  assert.equal(placedImage.kind, "image");
  assert.equal(placedImage.rotation, 45);
  const imageRegistered = await page.evaluate(
    (assetId) => Boolean(window.__gridscalr.store.project.assets[assetId]),
    placedImage.image?.assetId,
  );
  assert.equal(imageRegistered, true, "the placed image should reference a registered asset");
  assert.equal(
    await page.locator(".toolchest-image-override input").first().inputValue(),
    "0",
    "temporary image overrides should reset after placement",
  );
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(120);
  assert.equal(await itemById(imageId), null, "undo should remove the placed image");
  await page.keyboard.press("Escape");

  // 15. Tool Chest SVG tool: vector ghost, temporary override, placement and undo.
  await page.keyboard.press("Escape");
  await page.locator("[data-toolchest-btn]").click();
  await page.locator(".toolchest-panel").waitFor();
  await page.locator('.toolchest-tile[data-tool-id="tool_harness_svg"]').click();
  await page.waitForTimeout(120);
  const beforeSvg = await itemIds();
  const svgPoint = await mousePoint({ x: 380, y: 280 });
  await page.mouse.move(svgPoint.x, svgPoint.y);
  await page.waitForTimeout(120);
  assert.equal(
    await page.evaluate(() => window.__gridscalr.canvas.draftKind()),
    "toolChestSvg",
    "the armed SVG tool should show a shared-scene vector ghost",
  );
  const svgRotationInput = page.locator(".toolchest-svg-overrides input").first();
  await svgRotationInput.fill("30");
  await svgRotationInput.dispatchEvent("change");
  await clickPage({ x: 380, y: 280 });
  const svgId = (await itemIds()).find((id) => !beforeSvg.includes(id));
  assert.ok(svgId, "the armed SVG tool should place an image item");
  const placedSvg = await itemById(svgId);
  assert.equal(placedSvg.kind, "image");
  assert.equal(placedSvg.image?.mode, "annotation");
  assert.equal(placedSvg.rotation, 30);
  const svgAsset = await page.evaluate((assetId) => {
    const asset = window.__gridscalr.store.project.assets[assetId];
    return asset ? { kind: asset.kind, mime: asset.mime, hasArtwork: Boolean(asset.svg) } : null;
  }, placedSvg.image?.assetId);
  assert.deepEqual(svgAsset, {
    kind: "svg",
    mime: "image/svg+xml",
    hasArtwork: true,
  });
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(120);
  assert.equal(await itemById(svgId), null, "undo should remove the placed SVG");

  // 16. Browser fallback raw SVG fallback: accepted files import as vectors,
  // rejected files show the disabled raw action and desktop-only explanation.
  const beforeBrowserTools = await page.evaluate(
    () => window.__gridscalr.store.project.toolChest.sets[0].tools.length,
  );
  const svgChooserPromise = page.waitForEvent("filechooser");
  await page.locator(".toolchest-set-svg-btn").first().click();
  const svgChooser = await svgChooserPromise;
  await svgChooser.setFiles([
    {
      name: "Vector.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="1" y="1" width="18" height="18" fill="#00aa55"/></svg>',
        "utf8",
      ),
    },
    {
      name: "Complex.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><text x="1" y="10">Complex fallback</text></svg>',
        "utf8",
      ),
    },
  ]);
  const svgDialog = page.getByRole("dialog", { name: "SVG tool results" });
  await svgDialog.waitFor();
  await page.waitForTimeout(180);
  assert.ok(
    (await svgDialog.textContent())?.includes("1 added, 1 rejected"),
    "the browser picker should accept the vector SVG and reject the complex one",
  );
  const rawAction = svgDialog.locator(".toolchest-raw-fallback-btn");
  assert.equal(await rawAction.isDisabled(), true, "the raw fallback action should be disabled");
  const rawNote = svgDialog.locator(".toolchest-raw-disabled-note");
  assert.ok(
    (await rawNote.textContent())?.includes("desktop app's native renderer") &&
      (await rawNote.textContent())?.includes("Supported SVG files still import as vectors"),
    "the browser fallback should explain that the raw renderer is desktop-only",
  );
  const browserState = await page.evaluate(() => {
    const project = window.__gridscalr.store.project;
    return {
      tools: project.toolChest.sets[0].tools.length,
      assets: Object.values(project.assets).map((asset) => ({
        kind: asset.kind ?? "",
        hasArtwork: Boolean(asset.svg),
      })),
    };
  });
  assert.equal(
    browserState.tools,
    beforeBrowserTools + 1,
    "only the accepted vector SVG should add a tool",
  );
  assert.equal(
    browserState.assets.some(
      (asset) => asset.kind === "rawSvg" || (!asset.kind && !asset.hasArtwork),
    ),
    false,
    "the rejected file must not create a raw asset without confirmation",
  );
  await page.keyboard.press("Escape");
  await svgDialog.waitFor({ state: "detached" });

  assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);
  console.log(
    "Canvas regression passed: edit-safe Properties render, length, area, radius, diameter, arc, angle, slope, volume, deduction, dashed lines, label dragging, label connection/reset, resize, rotate, stamp and symbol resize, text, label/callout editing, hidden/locked, crop, split view and Tool Chest image/SVG placement.",
  );
} finally {
  await page?.close();
  await browser?.close();
  await vite?.stop();
}
