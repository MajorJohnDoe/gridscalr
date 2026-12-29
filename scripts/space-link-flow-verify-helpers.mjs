import assert from "node:assert/strict";
import { resolve } from "node:path";
import { openDemoProject, openSpacesRegister, settlePage } from "./ui-harness.mjs";

export const SHOTS = [
  "verify-link-panel-steel.png",
  "verify-link-panel-light-green.png",
  "verify-link-warnings-selected.png",
  "verify-link-narrow-900.png",
  "verify-link-narrow-600.png",
  "verify-after-confirm.png",
  "verify-after-unlink.png",
  "verify-empty-link.png",
  "verify-empty-unlink.png",
  "verify-touch-narrow.png",
];

export async function seed(page) {
  return page.evaluate(() => {
    const store = window.__gridscalr.store;
    const project = store.project;
    const now = new Date().toISOString();
    const measure = project.layers.find((layer) => layer.kind === "measure");
    const template = measure.items.find((item) => item.id === "item_floor_living");
    const base = {
      pageId: template.pageId,
      kind: "area",
      color: template.color,
      strokeWidth: 2,
      scale: template.scale,
      categoryId: template.categoryId,
      createdAt: now,
      updatedAt: now,
      areaShape: "rectangle",
      areaMode: "add",
    };
    const rect = (x, y, size = 44) => [
      { x, y },
      { x: x + size, y },
      { x: x + size, y: y + size },
      { x, y: y + size },
    ];
    const make = (id, label, x, y, extra = {}) => ({
      ...base,
      ...extra,
      id,
      label,
      points: extra.points ?? rect(x, y),
    });
    let page1Areas = 0;
    store.mutate((live) => {
      const layer = live.layers.find((entry) => entry.kind === "measure");
      layer.items = layer.items.filter((item) => !item.id.startsWith("item_verify_"));
      live.spaces = live.spaces.filter((space) => !space.id.startsWith("space_verify_"));
      const room = (id, name) => ({
        id,
        kind: "room",
        name,
        areaMode: "measured",
        parentId: "space_demo_floor",
        createdAt: now,
        updatedAt: now,
      });
      live.spaces.push(
        room("space_verify_kitchen", "Verify kitchen"),
        room("space_verify_full", "Verify full"),
        room("space_verify_empty", "Verify no unlink"),
      );
      const extra = [
        make("item_verify_excluded", "Excluded verify", 90, 310, { excludedFromTakeoff: true }),
        make("item_verify_noscale", "No scale verify", 150, 310, { scale: undefined }),
        make("item_verify_locked", "Locked verify", 210, 310, { locked: true }),
        make("item_verify_hidden", "Hidden verify", 270, 310, { visible: false }),
        make("item_verify_already", "Already linked verify", 330, 310, {
          spaceId: "space_verify_kitchen",
        }),
        make("item_verify_unlink_locked", "Unlink locked verify", 390, 310, {
          locked: true,
          spaceId: "space_verify_empty",
        }),
      ];
      for (let index = 0; index < 18; index += 1) {
        extra.push(
          make(`item_verify_many_${index}`, `Many verify ${index}`, 1180 + index * 30, 900, {
            points: rect(1180 + index * 30, 900, 20),
          }),
        );
      }
      layer.items.push(...extra);
      const noScale = layer.items.find((item) => item.id === "item_verify_noscale");
      delete noScale.scale;
      const groundYard = live.layers
        .flatMap((entry) => entry.items)
        .find((item) => item.id === "item_ground_yard");
      if (groundYard) groundYard.spaceId = "space_verify_full";
      page1Areas = layer.items.filter(
        (item) => item.kind === "area" && item.pageId === template.pageId,
      ).length;
    }, "change");
    store.setPage(1);
    return { revision: store.revision, page1Areas };
  });
}

export async function ensureTree(page, workspace) {
  const rail = workspace.locator('[data-tws-mount="spaces-rail"]');
  await rail.locator(".tws-space-tree").waitFor({ state: "visible" });
  if ((await rail.locator('[data-space-id="space_verify_kitchen"]').count()) === 0) {
    await rail.locator('[data-tree-toggle="space_demo_floor"]').click();
    await page.waitForTimeout(120);
  }
  await rail.locator('[data-space-id="space_verify_kitchen"]').waitFor({ state: "visible" });
  return rail;
}

async function canvasPoint(page, itemId) {
  return page.evaluate((id) => {
    const item = window.__gridscalr.store.project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === id);
    const xs = item.points.map((point) => point.x);
    const ys = item.points.map((point) => point.y);
    const center = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
    const local = window.__gridscalr.canvas.pageToScreen(center);
    const rect = document.getElementById("canvas-interaction").getBoundingClientRect();
    return { x: rect.left + local.x, y: rect.top + local.y };
  }, itemId);
}

export async function canvasClick(page, itemId) {
  const point = await canvasPoint(page, itemId);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(140);
}

export async function openFlow(page, rail, spaceId, mode) {
  const selector = mode === "link" ? ".space-link-action" : ".space-unlink-action";
  await rail.locator(`[data-space-id="${spaceId}"] ${selector}`).click();
  const panel = page.locator(".space-link-flow-panel");
  await panel.waitFor({ state: "visible" });
  return panel;
}

export async function workspaceOpen(page, workspace) {
  await page.locator(".space-link-flow-panel").waitFor({ state: "detached" });
  await workspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
}

export async function setTheme(page, theme) {
  await page.locator('.menu-trigger[data-menu="settings"]').click();
  await page.getByRole("menuitem", { name: "Preferences…" }).click();
  const prefs = page.getByRole("dialog", { name: "Preferences" });
  await prefs.waitFor();
  await prefs.getByLabel("Theme").selectOption(theme);
  await page.waitForFunction((value) => document.documentElement.dataset.theme === value, theme);
  await page.keyboard.press("Escape");
  await prefs.waitFor({ state: "detached" });
}

export async function selectedIds(page, ids) {
  return page.evaluate(
    (wanted) =>
      window.__gridscalr.store.project.layers
        .flatMap((layer) => layer.items)
        .filter((item) => wanted.includes(item.id))
        .map((item) => [item.id, item.spaceId ?? null]),
    ids,
  );
}

export async function runTouchScenario(browser, base, outDir) {
  const touchContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    hasTouch: true,
  });
  const touchPage = await touchContext.newPage();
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
  const touchPanel = await openFlow(touchPage, touchRail, "space_verify_kitchen", "link");
  const touchCandidate = touchPanel.locator(".space-link-flow-candidate:not(:disabled)").first();
  const touchSize = await touchCandidate.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  assert.ok(
    touchSize.height >= 40 && touchSize.width >= 24,
    `touch candidate ${JSON.stringify(touchSize)}`,
  );
  await touchCandidate.click();
  await touchPage.waitForTimeout(140);
  const touchBox = await touchPanel.boundingBox();
  assert.ok(touchBox.width <= 584 + 1, `touch narrow panel width ${touchBox.width}`);
  await touchPage.screenshot({ path: resolve(outDir, "verify-touch-narrow.png") });
  await touchPage.keyboard.press("Escape");
  await touchPanel.waitFor({ state: "detached" });
  await touchContext.close();
  return { coarse: true, candidate: touchSize, width: touchBox.width };
}
