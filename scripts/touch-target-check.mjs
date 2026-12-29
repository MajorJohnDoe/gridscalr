import assert from "node:assert/strict";
import {
  TOUCH_TARGET_EMULATION,
  TOUCH_TARGET_MIN_PX,
  formatTouchTargetFailure,
  touchTargetFailures,
} from "./accessibility-rules.mjs";
import {
  closeReopenedSettings,
  closeTakeoffWorkspace,
  createTwoOpenPages,
  launchBrowser,
  openCustomFieldsDialog,
  openDemoProject,
  openMarkupsItem,
  openOrderWorkspace,
  openPlacedTableInspector,
  openProjectDoctorDialog,
  openRawSvgFallbackResultDialog,
  openRecoveryCenterFromPreferences,
  openReportProblemDialog,
  openScheduleBuilder,
  openScheduleCsvImport,
  openSchedulePlacementDialog,
  openSelectionToolSaveDialog,
  openSpacesRegister,
  openSummaryTab,
  openTakeoffSettings,
  seedCustomField,
  seedSchedules,
  seedSpaces,
  seedToolChest,
  setLanguage,
  settlePage,
  startVite,
} from "./ui-harness.mjs";

/**
 * Touch-target gate for coarse pointers.
 *
 * The context is created with `hasTouch: true`, which makes Chromium report
 * `(pointer: coarse)`; the assertion therefore covers the real CSS media query
 * rather than a synthetic override. Every visible control on the shell, the
 * Layers and Markups panels and the main dialogs must measure at least
 * 24 × 24 CSS pixels — the WCAG 2.2 AA target-size minimum.
 */
const port = Number(process.env.GRIDSCALR_TOUCH_TARGET_PORT ?? 1439);

const READ_CONTROLS = (rootSelector) => {
  const root = rootSelector ? document.querySelector(rootSelector) : document;
  if (!root) return [];
  const hidden = (node) => {
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return true;
    if (node.closest("[hidden]")) return true;
    return node.getClientRects().length === 0;
  };
  const controls = [];
  const seen = new Set();
  const candidates = root.querySelectorAll(
    "button, [role=button], a[href], select, input, textarea, summary, [tabindex='0']",
  );
  for (const node of candidates) {
    if (node.getAttribute("aria-hidden") === "true") continue;
    if (node instanceof HTMLInputElement) {
      if (node.type === "hidden") continue;
      // The colour input is an aria-hidden proxy; the swatch beside it is the target.
      if (node.classList.contains("layer-color-input")) continue;
    }
    let target = node;
    if (
      node instanceof HTMLInputElement &&
      (node.type === "checkbox" || node.type === "radio") &&
      node.closest("label")
    ) {
      target = node.closest("label");
    }
    if (seen.has(target)) continue;
    seen.add(target);
    if (hidden(node) || hidden(target)) continue;
    const rect = target.getBoundingClientRect();
    controls.push({
      tag: target.tagName.toLowerCase(),
      label:
        target.getAttribute("aria-label") ||
        target.getAttribute("title") ||
        (target.textContent ?? "").trim().slice(0, 40),
      className: typeof target.className === "string" ? target.className : "",
      width: Math.round(rect.width * 10) / 10,
      height: Math.round(rect.height * 10) / 10,
    });
  }
  return controls;
};

let browser;
let vite;

try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: true,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await openDemoProject(page, { base: vite.base });
  await seedCustomField(page);
  await seedSpaces(page);
  await seedSchedules(page);
  await seedToolChest(page);
  await createTwoOpenPages(page);

  const coarse = await page.evaluate(() => ({
    pointer: matchMedia("(pointer: coarse)").matches,
    any: matchMedia("(any-pointer: coarse)").matches,
  }));
  assert.equal(
    coarse.pointer,
    true,
    `the coarse-pointer emulation did not apply (${TOUCH_TARGET_EMULATION})`,
  );
  assert.equal(coarse.any, true, "any-pointer: coarse should match the emulated context");

  const surfaces = [];
  const collect = async (surface, rootSelector) => {
    await settlePage(page);
    const controls = await page.evaluate(READ_CONTROLS, rootSelector ?? null);
    assert.ok(controls.length > 0, `${surface}: no controls were found to measure`);
    surfaces.push({ surface, controls });
  };

  await collect("shell");

  await page.locator("[data-toolchest-btn]").click();
  await page.locator(".toolchest-panel").waitFor();
  await collect("tool-chest", ".toolchest-panel");
  await page.locator("[data-toolchest-manage]").click();
  const managerDialog = page.locator(".toolchest-manager-dialog");
  await managerDialog.waitFor();
  await collect("tool-chest-manager", ".toolchest-manager-dialog");
  await managerDialog.locator('.dlg-tab[data-tab="storage"]').click();
  await managerDialog.locator("#mgr-panel-storage .storage-grid").waitFor();
  await collect("tool-chest-manager-storage", ".toolchest-manager-dialog");
  await page.keyboard.press("Escape");
  await managerDialog.waitFor({ state: "detached" });
  if (!(await page.locator(".toolchest-panel").isVisible())) {
    await page.locator("[data-toolchest-btn]").click();
    await page.locator(".toolchest-panel").waitFor();
  }
  const rawResults = await openRawSvgFallbackResultDialog(page);
  await collect("raw-svg-fallback-results", ".toolchest-svg-results-window");
  await page.keyboard.press("Escape");
  await rawResults.waitFor({ state: "detached" });
  if (!(await page.locator(".toolchest-panel").isVisible())) {
    await page.locator("[data-toolchest-btn]").click();
    await page.locator(".toolchest-panel").waitFor();
  }
  await page.locator(".toolchest-tile").first().click();
  await settlePage(page);
  await collect("image-overrides", ".context-bar");
  await page.keyboard.press("Escape");
  await page.locator('.toolchest-tile[data-tool-id="tool_harness_svg"]').click();
  await settlePage(page);
  await collect("svg-overrides", ".context-bar");
  await page.keyboard.press("Escape");
  await page.locator('.dock-tab[data-tab="pages"]').click();
  await page.locator(".toolchest-panel").waitFor({ state: "detached" });

  const selectionSave = await openSelectionToolSaveDialog(page);
  await collect("selection-save-dialog", ".toolchest-selection-save-dialog");
  await page.keyboard.press("Escape");
  await selectionSave.waitFor({ state: "detached" });
  await page.evaluate(() => window.__gridscalr.store.clearSelection());

  await page.keyboard.press("a");
  await page.getByRole("button", { name: /New measurement options/ }).click();
  const measurementFlyout = page.getByRole("dialog", { name: "New measurement options" });
  await measurementFlyout.waitFor();
  await collect("measurement flyout", ".tool-flyout.is-measurement");
  await page.keyboard.press("Escape");
  await measurementFlyout.waitFor({ state: "detached" });
  await page.keyboard.press("v");

  await page.locator('.dock-tab[data-tab="layers"]').click();
  await page.getByRole("button", { name: "Expand all", exact: true }).click();
  await collect("layers");
  await page.getByRole("button", { name: "Collapse all", exact: true }).click();

  await page.keyboard.press("Control+l");
  await page.locator(".markups-panel").waitFor({ state: "visible" });
  await collect("markups");
  await page.keyboard.press("Control+l");
  await page.locator(".markups-panel").waitFor({ state: "hidden" });

  await page.keyboard.press("Control+,");
  const projectSettings = page.getByRole("dialog", { name: "Project settings" });
  await projectSettings.waitFor();
  await collect("project-settings", ".project-settings-window");
  await page.keyboard.press("Escape");
  await projectSettings.waitFor({ state: "detached" });

  const fieldsDialog = await openCustomFieldsDialog(page);
  await collect("fields", ".fields-dialog");
  await page.keyboard.press("Escape");
  await fieldsDialog.waitFor({ state: "detached" });
  await closeReopenedSettings(page);

  const spacesWorkspace = await openSpacesRegister(page);
  await spacesWorkspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
  await collect("spaces", ".tws");
  const flowPanel = page.locator(".space-link-flow-panel");
  await spacesWorkspace.locator('[data-space-id="space_demo_office"] .space-link-action').click();
  await flowPanel.waitFor({ state: "visible" });
  const flowCandidate = flowPanel.locator(".space-link-flow-candidate:not(:disabled)");
  if ((await flowCandidate.count()) > 0) await flowCandidate.first().click();
  await collect("space-link-flow", ".space-link-flow-panel");
  await page.setViewportSize({ width: 600, height: 720 });
  await settlePage(page);
  await collect("space-link-flow-narrow", ".space-link-flow-panel");
  const narrowOverflow = await flowPanel.evaluate((node) => ({
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
  }));
  assert.ok(
    narrowOverflow.scrollWidth <= narrowOverflow.clientWidth + 1,
    `flow panel should not overflow horizontally at 600px (${narrowOverflow.scrollWidth} > ${narrowOverflow.clientWidth})`,
  );
  const flowTargets = surfaces
    .filter((entry) => entry.surface.startsWith("space-link-flow"))
    .flatMap((entry) => entry.controls.map((control) => ({ ...control, surface: entry.surface })));
  assert.ok(
    flowTargets.length > 0,
    "Space link/unlink panel should expose visible coarse controls",
  );
  const flowFailures = touchTargetFailures(flowTargets, 44);
  assert.deepEqual(
    flowFailures,
    [],
    `Space link/unlink panel controls must be at least 44×44 CSS px: ` +
      flowFailures.map((failure) => formatTouchTargetFailure(failure, 44)).join("; "),
  );
  console.log(
    `Space link/unlink panel coarse targets: ${flowTargets.length} controls across wide and narrow panels ` +
      `(minimum ${Math.min(...flowTargets.map((c) => c.width))}×${Math.min(...flowTargets.map((c) => c.height))} px; required 44×44).`,
  );
  await page.keyboard.press("Escape");
  await flowPanel.waitFor({ state: "detached" });
  await spacesWorkspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await closeTakeoffWorkspace(page);
  await spacesWorkspace.waitFor({ state: "hidden" });
  await openMarkupsItem(page, "item_floor_living");
  await collect("fields-inspector", ".selection-section");
  await openSummaryTab(page);
  await collect("summary", ".schedules-panel");
  const placement = await openSchedulePlacementDialog(page);
  await collect("schedule-placement", ".schedules-placement-window");
  await page.keyboard.press("Escape");
  await placement.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);
  const builder = await openScheduleBuilder(page);
  await collect("schedule-builder", ".schedules-builder-window");
  await page.keyboard.press("Escape");
  await builder.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);
  const csv = await openScheduleCsvImport(page);
  await collect("schedule-csv", ".schedules-csv-modal");
  await page.keyboard.press("Escape");
  await csv.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);
  await openPlacedTableInspector(page);
  await collect("schedule-inspector", ".selection-section");

  const HUB_TABS = ["takeoff-objects", "takeoff-fields", "takeoff-tables", "takeoff-cards"];
  for (const [index, surface] of HUB_TABS.entries()) {
    await openTakeoffSettings(page, index);
    await collect(surface, ".tws");
    await closeTakeoffWorkspace(page);
  }
  await setLanguage(page, "sv");
  for (const [index, surface] of HUB_TABS.entries()) {
    await openTakeoffSettings(page, index);
    await collect(`${surface}-sv`, ".tws");
    await closeTakeoffWorkspace(page);
  }
  await setLanguage(page, "en");

  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.getByRole("menuitem", { name: "Preferences…" }).click();
  const preferences = page.getByRole("dialog", { name: "Preferences" });
  await preferences.waitFor();
  await collect("preferences", ".preferences-window");
  // Data owns the autosave switches and interval segmented control; the
  // default General category alone never measured those coarse targets.
  await preferences.locator('.d-cat[data-section="data"]').click();
  await preferences.locator('[data-settings-panel="data"]').waitFor({ state: "visible" });
  await collect("preferences-data", ".preferences-window");
  const dataTargets = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.preferences-window button[role="switch"], .preferences-window .segmented-btn',
      ),
    ].map((node) => {
      const box = node.getBoundingClientRect();
      return {
        className: node.className,
        width: Math.round(box.width * 10) / 10,
        height: Math.round(box.height * 10) / 10,
      };
    }),
  );
  assert.equal(
    dataTargets.length,
    5,
    "Preferences Data should expose two switches and three interval buttons",
  );
  for (const target of dataTargets) {
    assert.ok(
      target.width >= 44 && target.height >= 44,
      `Preferences Data ${target.className} is ${target.width}×${target.height} px; ` +
        "V5 coarse targets require 44×44",
    );
  }
  await page.keyboard.press("Escape");
  await preferences.waitFor({ state: "detached" });

  // L4 reading and recovery surfaces.
  await page.keyboard.press("F1");
  const helpDialog = page.locator(".help-dialog");
  await helpDialog.waitFor();
  await collect("help-dialog", ".help-dialog");
  await page.keyboard.press("Escape");
  await helpDialog.waitFor({ state: "detached" });

  const recoveryCenter = await openRecoveryCenterFromPreferences(page);
  await collect("recovery-center", ".recovery-center-dialog");
  await page.keyboard.press("Escape");
  await recoveryCenter.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Preferences" }).waitFor({ state: "detached" });

  const reportDialog = await openReportProblemDialog(page);
  await collect("report-problem", ".report-problem-dialog");
  await page.keyboard.press("Escape");
  await reportDialog.waitFor({ state: "detached" });

  const doctor = await openProjectDoctorDialog(page);
  for (const [index, surface] of [
    "project-doctor",
    "project-doctor-sources",
    "project-doctor-load",
    "project-doctor-repairs",
  ].entries()) {
    if (index > 0) await doctor.locator('.dlg-tab[role="tab"]').nth(index).click();
    await collect(surface, ".project-doctor-dialog");
  }
  await page.keyboard.press("Escape");
  await doctor.waitFor({ state: "detached" });

  const orderWorkspace = await openOrderWorkspace(page);
  await collect("quantities", ".tws");
  await closeTakeoffWorkspace(page);
  await orderWorkspace.waitFor({ state: "hidden" });

  assert.deepEqual(pageErrors, [], "the touch-target run should not raise page errors");

  const failures = touchTargetFailures(
    surfaces.flatMap((entry) =>
      entry.controls.map((control) => ({ ...control, surface: entry.surface })),
    ),
    TOUCH_TARGET_MIN_PX,
  );
  const total = surfaces.reduce((sum, entry) => sum + entry.controls.length, 0);
  for (const entry of surfaces) {
    console.log(`${entry.surface}: ${entry.controls.length} visible control(s) measured.`);
  }
  for (const failure of failures) console.error(formatTouchTargetFailure(failure));
  if (failures.length > 0) {
    console.error(
      `Touch-target gate failed: ${failures.length} of ${total} controls are below ` +
        `${TOUCH_TARGET_MIN_PX}×${TOUCH_TARGET_MIN_PX} CSS px on a coarse pointer.`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Touch-target gate passed: ${total} controls across ${surfaces.length} surfaces are at least ` +
        `${TOUCH_TARGET_MIN_PX}×${TOUCH_TARGET_MIN_PX} CSS px with ${TOUCH_TARGET_EMULATION}.`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (vite) await vite.stop();
}
