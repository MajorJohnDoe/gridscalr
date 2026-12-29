import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  closeTakeoffWorkspace,
  launchBrowser,
  openDemoProject,
  openSpacesRegister,
  seedToolChest,
  setLanguage,
  settlePage,
  startVite,
  waitForToastsGone,
} from "./ui-harness.mjs";
import {
  SHOTS,
  canvasClick,
  ensureTree,
  openFlow,
  seed,
  selectedIds,
  setTheme,
  workspaceOpen,
} from "./space-link-flow-verify-helpers.mjs";
import {
  verifyCanonicalPanelState,
  verifyDesktopHint,
  verifySpacePan,
  verifyToastStacking,
  verifyToolChestLocked,
  verifyToolChestUnlocked,
} from "./space-link-flow-verify-interactions.mjs";
import { verifyKeyboardFlows } from "./space-link-flow-verify-keyboard.mjs";
import { runTouchScenario } from "./space-link-flow-verify-touch.mjs";

const OUT = resolve(".planning/ui-review-755");

let vite;
let browser;
const report = { screenshots: SHOTS };
try {
  await mkdir(OUT, { recursive: true });
  vite = await startVite();
  browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openDemoProject(page, { base: vite.base });
  report.seeded = await seed(page);
  await seedToolChest(page);
  await settlePage(page);
  await page.evaluate(() => window.__gridscalr.store.setTool("area"));
  await page.evaluate(() =>
    window.__gridscalr.store.setSelection({
      layerId: window.__gridscalr.store.project.layers.find((layer) => layer.kind === "measure").id,
      itemId: "item_verify_many_0",
    }),
  );
  const ordinarySelection = await page.evaluate(() =>
    JSON.stringify(window.__gridscalr.store.ui.selection),
  );
  const baseline = await selectedIds(page, ["item_floor_living", "item_verify_already"]);

  const workspace = await openSpacesRegister(page);
  const rail = await ensureTree(page, workspace);

  // Keyboard-only open, candidate arrows/Space, Tab and Enter confirm, then undo.
  Object.assign(report, await verifyKeyboardFlows(page, workspace, rail, baseline));

  // Link flow with top menu/editable/tool guard, canvas click, warnings, drag and narrow/themes.
  let panel = await openFlow(page, rail, "space_verify_kitchen", "link");
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator(".menu-root").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  await page.locator(".menu-root").waitFor({ state: "detached" });
  assert.equal(await panel.isVisible(), true, "menu Escape must not cancel the flow");
  report.topMenuEscape = { menuClosed: true, flowStayedOpen: true };

  await page.locator(".page-input").focus();
  await page.locator(".page-input").fill("");
  await page.keyboard.type("1");
  assert.equal(await page.locator(".page-input").inputValue(), "1");
  await page.keyboard.press("Escape");
  assert.equal(
    await panel.isVisible(),
    true,
    "Escape in an editable field must not cancel the flow",
  );
  await panel.focus();
  const editableTyping = await page.locator(".page-input").inputValue();
  report.editableField = { value: editableTyping, flowStayedOpen: true };

  const panTool = page.locator('.tool-rail [data-tool="pan"]');
  assert.equal(await panTool.getAttribute("aria-disabled"), "true");
  await panTool.dispatchEvent("click");
  assert.equal(await page.evaluate(() => window.__gridscalr.store.ui.activeTool), "select");
  assert.match(
    await panel.locator(".space-link-flow-live").innerText(),
    /Drawing tools are unavailable/,
  );
  report.toolLock = { disabled: true, noticeShown: true };
  report.hint = await verifyDesktopHint(page, panel);
  report.spacePan = await verifySpacePan(page, panel);
  report.toolChestLock = await verifyToolChestLocked(page, panel);

  await canvasClick(page, "item_floor_living");
  assert.equal(
    await panel
      .locator('[data-space-link-candidate="item_floor_living"]')
      .getAttribute("aria-pressed"),
    "true",
    "actual canvas click should select an eligible area",
  );
  const excluded = panel.locator('[data-space-link-candidate="item_verify_excluded"]');
  const noScale = panel.locator('[data-space-link-candidate="item_verify_noscale"]');
  const hidden = panel.locator('[data-space-link-candidate="item_verify_hidden"]');
  const locked = panel.locator('[data-space-link-candidate="item_verify_locked"]');
  const already = panel.locator('[data-space-link-candidate="item_verify_already"]');
  assert.equal(await hidden.isDisabled(), true);
  assert.equal(await locked.isDisabled(), true);
  assert.equal(await already.isDisabled(), true);
  assert.match(await hidden.innerText(), /Hidden measurements cannot be selected/);
  assert.match(await locked.innerText(), /Locked measurements cannot be selected/);
  assert.match(await already.innerText(), /already linked/i);
  assert.match(await excluded.innerText(), /excluded/i);
  assert.match(await noScale.innerText(), /scale/i);
  await excluded.click();
  await noScale.click();
  const many = panel.locator('[data-space-link-candidate="item_verify_many_17"]');
  const scroll = panel.locator(".space-link-flow-scroll");
  await scroll.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await many.click();
  assert.equal(await panel.locator(".space-link-flow-selected-row").count(), 4);
  const preservedScroll = await scroll.evaluate((node) => node.scrollTop);
  assert.ok(preservedScroll > 0, "scroll position should survive selection rerender");
  assert.equal(
    await page.evaluate(() => document.activeElement?.dataset?.spaceLinkCandidate),
    "item_verify_many_17",
  );
  const warningsShot = resolve(OUT, "verify-link-warnings-selected.png");
  await page.screenshot({ path: warningsShot });
  const order = await panel
    .locator(".space-link-flow-candidate")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.spaceLinkCandidate));
  assert.ok(
    order.indexOf("item_verify_many_17") < order.indexOf("item_verify_locked"),
    "eligible candidates should sort before unavailable rows",
  );
  const removeButtons = panel.locator(".space-link-flow-selected-row .space-link-flow-remove");
  const removedLabel = await removeButtons.last().getAttribute("aria-label");
  await removeButtons.last().scrollIntoViewIfNeeded();
  const removeScroll = await scroll.evaluate((node) => node.scrollTop);
  await removeButtons.last().click();
  assert.equal(await panel.locator(".space-link-flow-selected-row").count(), 3);
  const focusAfterRemove = await page.evaluate(
    () => document.activeElement?.getAttribute("aria-label") ?? null,
  );
  const expectedFocus = await panel
    .locator(".space-link-flow-selected-row .space-link-flow-remove")
    .last()
    .getAttribute("aria-label");
  assert.notEqual(focusAfterRemove, removedLabel);
  assert.equal(focusAfterRemove, expectedFocus);
  const removeScrollAfter = await scroll.evaluate((node) => node.scrollTop);
  assert.ok(
    Math.abs(removeScrollAfter - removeScroll) <= 1,
    `removing a selected row should keep scroll (${removeScroll} -> ${removeScrollAfter})`,
  );
  report.focusAfterRemove = { focused: focusAfterRemove, scrollUnchanged: true };
  const header = panel.locator(".space-link-flow-header");
  const box = await panel.boundingBox();
  const headerBox = await header.boundingBox();
  await page.mouse.move(headerBox.x + 80, headerBox.y + 18);
  await page.mouse.down();
  await page.mouse.move(-300, -300, { steps: 5 });
  await page.mouse.up();
  const clamped = await panel.boundingBox();
  assert.ok(clamped.x >= 8 && clamped.y >= 8, "dragged panel clamps to the viewport");
  await page.mouse.move(clamped.x + 80, clamped.y + 18);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 18, { steps: 5 });
  await page.mouse.up();
  report.multiSelect = { selected: 4, afterRemove: 3, order, clamped, preservedScroll };

  await page.screenshot({ path: resolve(OUT, "verify-link-panel-steel.png") });

  await setTheme(page, "light-green");
  assert.equal(
    await panel.isVisible(),
    true,
    "closing Preferences with Escape must not close the flow",
  );
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light-green");
  await page.screenshot({ path: resolve(OUT, "verify-link-panel-light-green.png") });
  report.themeDialog = { theme: "light-green", flowStayedOpen: true };

  await setLanguage(page, "sv");
  assert.match(await panel.locator("#space-link-flow-title").innerText(), /^Länka mätningar till/);
  assert.match(await panel.locator(".space-link-flow-hint").innerText(), /Ctrl\/Cmd/);
  await setLanguage(page, "en");
  report.languageSwitch = { relabelled: true, hint: true };

  await page.setViewportSize({ width: 900, height: 700 });
  await settlePage(page);
  assert.equal(
    await panel.locator(".space-link-flow-confirm").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight;
    }),
    true,
    "confirm footer stays visible at 900×700",
  );
  await page.screenshot({ path: resolve(OUT, "verify-link-narrow-900.png") });
  await page.setViewportSize({ width: 600, height: 700 });
  await settlePage(page);
  const narrowBox = await panel.boundingBox();
  assert.ok(narrowBox.width <= 584 + 1, `narrow panel width ${narrowBox.width}`);
  assert.equal(
    await panel.locator(".space-link-flow-confirm").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight;
    }),
    true,
    "confirm footer stays visible at 600×700",
  );
  await page.screenshot({ path: resolve(OUT, "verify-link-narrow-600.png") });
  await page.setViewportSize({ width: 1280, height: 800 });
  await settlePage(page);
  report.narrow = { w900FooterVisible: true, w600Width: narrowBox.width };

  const preConfirmRevision = await page.evaluate(() => window.__gridscalr.store.revision);
  await panel.locator(".space-link-flow-confirm").click();
  await workspaceOpen(page, workspace);
  assert.equal(
    await workspace.locator('[data-space-id="space_verify_kitchen"]').getAttribute("aria-selected"),
    "true",
  );
  assert.equal(
    await page.evaluate(() => window.__gridscalr.store.revision),
    preConfirmRevision + 1,
  );
  const afterLink = await selectedIds(page, [
    "item_floor_living",
    "item_verify_excluded",
    "item_verify_noscale",
  ]);
  assert.ok(afterLink.every(([, spaceId]) => spaceId === "space_verify_kitchen"));
  assert.equal((await selectedIds(page, ["item_verify_many_17"]))[0][1], null);
  assert.equal(
    await page.evaluate(() => JSON.stringify(window.__gridscalr.store.ui.selection)),
    ordinarySelection,
  );
  await page.screenshot({ path: resolve(OUT, "verify-after-confirm.png") });
  report.linkConfirm = { oneUndo: true, selectedSpace: "space_verify_kitchen", afterLink };
  await waitForToastsGone(page);

  // Unlink from the now-populated room: enabled panel in both themes, cancel, then confirm/undo.
  await setTheme(page, "steel");
  const unlinkRev = await page.evaluate(() => window.__gridscalr.store.revision);
  panel = await openFlow(page, rail, "space_verify_kitchen", "unlink");
  await canvasClick(page, "item_floor_living");
  assert.equal(
    await panel
      .locator('[data-space-link-candidate="item_floor_living"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.screenshot({ path: resolve(OUT, "verify-unlink-panel-steel.png") });
  await setTheme(page, "light-green");
  assert.equal(
    await panel.isVisible(),
    true,
    "closing Preferences must keep the unlink panel open",
  );
  await page.screenshot({ path: resolve(OUT, "verify-unlink-panel-light-green.png") });
  await panel.locator(".space-link-flow-cancel").click();
  await workspaceOpen(page, workspace);
  assert.equal(await page.evaluate(() => window.__gridscalr.store.revision), unlinkRev);

  panel = await openFlow(page, rail, "space_verify_kitchen", "unlink");
  assert.equal(await panel.getAttribute("data-mode"), "unlink");
  await canvasClick(page, "item_floor_living");
  await panel.locator(".space-link-flow-confirm").click();
  await workspaceOpen(page, workspace);
  assert.equal((await selectedIds(page, ["item_floor_living"]))[0][1], null);
  await page.screenshot({ path: resolve(OUT, "verify-after-unlink.png") });
  await page.evaluate(() => window.__gridscalr.store.undo());
  await page.waitForTimeout(160);
  assert.equal((await selectedIds(page, ["item_floor_living"]))[0][1], "space_verify_kitchen");
  report.unlinkFlow = {
    cancelUnchanged: true,
    confirmOneUndo: true,
    screenshots: ["verify-unlink-panel-steel.png", "verify-unlink-panel-light-green.png"],
  };

  // Empty/no-eligible states: blocked unlink, all-linked page and empty page.
  panel = await openFlow(page, rail, "space_verify_empty", "unlink");
  assert.match(await panel.innerText(), /available to unlink/);
  report.emptyUnlinkCanonical = await verifyCanonicalPanelState(page, panel, /available to unlink/);
  await page.screenshot({ path: resolve(OUT, "verify-empty-unlink.png") });
  assert.equal(await panel.locator(".space-link-flow-confirm").isDisabled(), true);
  await page.keyboard.press("Escape");
  await workspaceOpen(page, workspace);

  panel = await openFlow(page, rail, "space_verify_full", "link");
  await page.evaluate(() => window.__gridscalr.store.setPage(3));
  await page.waitForTimeout(160);
  assert.match(await panel.innerText(), /can be linked/);
  report.emptyLinkCanonical = await verifyCanonicalPanelState(page, panel, /can be linked/);
  await page.screenshot({ path: resolve(OUT, "verify-empty-link.png") });
  await page.evaluate(() => window.__gridscalr.store.setPage(4));
  await page.waitForTimeout(160);
  assert.match(await panel.innerText(), /No area measurements on this page/);
  assert.equal(await panel.locator(".space-link-flow-confirm").isDisabled(), true);
  report.emptyPageCanonical = await verifyCanonicalPanelState(
    page,
    panel,
    /No area measurements on this page/,
  );
  await page.keyboard.press("Escape");
  await workspaceOpen(page, workspace);
  await page.evaluate(() => window.__gridscalr.store.setPage(1));
  report.emptyStates = { unlink: true, allLinked: true, noArea: true };

  report.toastStack = await verifyToastStacking(page, workspace, rail);
  await closeTakeoffWorkspace(page);
  await workspace.waitFor({ state: "hidden" });
  report.toolChestAfter = await verifyToolChestUnlocked(page);

  // Coarse touch context at narrow width with the real touch-target controls.
  report.touch = await runTouchScenario(browser, vite.base, OUT);

  assert.deepEqual(errors, [], `page errors: ${errors.join(" | ")}`);
  report.ok = true;
  report.errors = errors;
  await writeFile(resolve(OUT, "verify-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close().catch(() => undefined);
  await vite?.stop();
}
