import assert from "node:assert/strict";
import {
  UI_SCALE_MIN_CANVAS_PX,
  UI_SCALE_REGIONS,
  uiScaleViewports,
} from "./accessibility-rules.mjs";
import { captureLabels } from "./docs-capture-labels.mjs";
import {
  closeReopenedSettings,
  closeTakeoffWorkspace,
  launchBrowser,
  openCustomFieldsDialog,
  openDemoProject,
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
 * UI-scale check.
 *
 * OS scaling is emulated as the CSS viewport the reference 1920 × 1080 window
 * leaves at 100 %, 150 % and 200 %: 1920 × 1080, 1280 × 720 and 960 × 540.
 * At each scale the shell must keep its primary regions free of horizontal
 * overflow, leave a usable canvas, keep every menu item inside the window and
 * open its dialogs inside the viewport. Device-pixel rendering at a fractional
 * device scale factor is not observable in the browser fallback and stays in
 * the manual checklist.
 */
const port = Number(process.env.GRIDSCALR_UI_SCALE_PORT ?? 1440);
const viewports = uiScaleViewports();

let browser;
let vite;

async function readShell(page, label) {
  await settlePage(page);
  const shell = await page.evaluate(
    ({ regions, minCanvas }) => {
      const measure = (selector) => {
        const node = document.querySelector(selector);
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          overflow: node.scrollWidth - node.clientWidth,
        };
      };
      return {
        docScroll: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        canvas: measure(".canvas-host"),
        regions: regions.map((region) => ({ ...region, size: measure(region.selector) })),
        minCanvas,
      };
    },
    { regions: UI_SCALE_REGIONS, minCanvas: UI_SCALE_MIN_CANVAS_PX },
  );
  assert.ok(
    shell.docScroll <= shell.innerWidth,
    `${label}: the shell overflows the window horizontally (${shell.docScroll} > ${shell.innerWidth})`,
  );
  for (const region of shell.regions) {
    assert.ok(region.size, `${label}: ${region.label} is missing`);
    assert.ok(
      region.size.overflow <= 1,
      `${label}: ${region.label} clips ${region.size.overflow}px horizontally`,
    );
  }
  assert.ok(
    shell.canvas?.width >= shell.minCanvas,
    `${label}: the canvas is only ${shell.canvas?.width}px wide (minimum ${shell.minCanvas})`,
  );
  return shell;
}

async function assertMenusFit(page, label) {
  await page.getByRole("menuitem", { name: "File" }).click();
  await page.locator(".menu-panel").first().waitFor();
  // Open the Export submenu so both levels are measured.
  await page.locator(".menu-item.menu-submenu", { hasText: "Export" }).hover();
  await page.waitForTimeout(150);
  const panels = await page.evaluate(() =>
    [...document.querySelectorAll(".menu-panel")].map((panel) => {
      const rect = panel.getBoundingClientRect();
      const items = [...panel.querySelectorAll(".menu-item")].map((item) => {
        const itemRect = item.getBoundingClientRect();
        return { label: (item.textContent ?? "").trim().slice(0, 40), bottom: itemRect.bottom };
      });
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        items,
      };
    }),
  );
  assert.ok(panels.length >= 2, `${label}: the File and Export menus should both be open`);
  for (const panel of panels) {
    assert.ok(
      panel.left >= 0 &&
        panel.top >= 0 &&
        panel.right <= page.viewportSize().width &&
        panel.bottom <= page.viewportSize().height,
      `${label}: a menu panel sits outside the window (${panel.left},${panel.top} → ${panel.right},${panel.bottom})`,
    );
    for (const item of panel.items) {
      assert.ok(
        item.bottom <= page.viewportSize().height,
        `${label}: the menu item "${item.label}" is below the window`,
      );
    }
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
}

async function assertObjectsActionsReachable(page, label) {
  // Let the dialog entry animation settle before measuring target sizes.
  await settlePage(page);
  const report = await page.evaluate(() => {
    const wrap = document.querySelector(".takeoff-object-table-wrap");
    const head = document.querySelector(".takeoff-object-table thead th:last-child");
    const rows = [...document.querySelectorAll(".takeoff-object-row")];
    if (!wrap || !head || !rows.length) return { error: "the Objects table is missing" };
    const wrapBox = wrap.getBoundingClientRect();
    const problems = [];
    const heads = [...document.querySelectorAll(".takeoff-object-table thead th")];
    if (heads.length !== 6) {
      problems.push(`the canonical Objects table should have 6 headers (found ${heads.length})`);
    }
    const foot = document.querySelector(".takeoff-objects .takeoff-object-foot");
    if (!foot || !foot.textContent?.trim()) {
      problems.push("the derived Objects footer is missing");
    }
    const actionsBox = head.getBoundingClientRect();
    if (actionsBox.right > wrapBox.right + 1 || actionsBox.left < wrapBox.left - 1) {
      problems.push(`the Actions header is outside the visible table`);
    }
    for (const row of rows) {
      const cell = row.lastElementChild;
      if (!cell) {
        problems.push(`a row has no Actions cell`);
        continue;
      }
      const cellBox = cell.getBoundingClientRect();
      if (cellBox.right > wrapBox.right + 1 || cellBox.left < wrapBox.left - 1) {
        problems.push(`the Actions cell of ${row.dataset.objectId} is clipped horizontally`);
      }
      for (const button of cell.querySelectorAll("button")) {
        const box = button.getBoundingClientRect();
        if (box.width < 24 || box.height < 24) {
          problems.push(`a control in ${row.dataset.objectId} is ${Math.round(box.width)}px wide`);
        }
        if (box.right > wrapBox.right + 1 || box.left < wrapBox.left - 1) {
          problems.push(`a control in ${row.dataset.objectId} is outside the visible table`);
        }
      }
    }
    const addRow = document.querySelector(".takeoff-object-add .input-row");
    if (!addRow) {
      problems.push("the add-object row is missing");
    } else {
      const rowBox = addRow.getBoundingClientRect();
      const controls = [...addRow.querySelectorAll("input, select, button")];
      if (controls.length !== 3) problems.push("the add-object row lost a control");
      for (const control of controls) {
        const box = control.getBoundingClientRect();
        if (box.right > rowBox.right + 1 || box.width < 48) {
          problems.push(`an add-object control is squeezed to ${Math.round(box.width)}px`);
        }
      }
    }
    return { problems };
  });
  assert.ok(!report.error, `${label}: ${report.error}`);
  assert.deepEqual(report.problems, [], `${label}: ${report.problems.join("; ")}`);
  const rows = page.locator(".takeoff-objects .takeoff-object-row");
  const rowCount = await rows.count();
  const search = page.locator(".takeoff-objects .takeoff-object-search input");
  await search.fill("zzzz");
  const clear = page.locator(".takeoff-object-empty .takeoff-object-clear-filter");
  await clear.waitFor({ state: "visible" });
  await clear.click();
  await page.waitForFunction(() => document.querySelectorAll(".takeoff-object-row").length > 0);
  assert.equal(await search.inputValue(), "");
  assert.equal(
    await rows.count(),
    rowCount,
    `${label}: clearing the Object filter should restore every row`,
  );
}

async function assertWorkspaceFits(page, label, open) {
  await open();
  const workspace = page.locator(".tws");
  await workspace.waitFor({ state: "visible" });
  await settlePage(page);
  const box = await workspace.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      overflow: node.scrollWidth - node.clientWidth,
    };
  });
  const viewport = page.viewportSize();
  assert.ok(
    box.left >= 0 && box.top >= 0 && box.right <= viewport.width && box.bottom <= viewport.height,
    `${label}: the workspace sits outside the window (${box.left},${box.top} → ${box.right},${box.bottom})`,
  );
  assert.ok(box.overflow <= 1, `${label}: the workspace clips ${box.overflow}px horizontally`);
  assert.equal(
    await page.locator(".takeoff-dialog-window, .takeoff-settings-window").count(),
    0,
    `${label}: the old takeoff dialog/hub shell must not open`,
  );
  await closeTakeoffWorkspace(page);
  return box;
}

async function assertDialogFits(page, label, open, name) {
  await open();
  const dialog = name ? page.getByRole("dialog", { name }) : page.getByRole("dialog");
  await dialog.waitFor();
  await settlePage(page);
  const box = await dialog.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      scroll: node.scrollHeight - node.clientHeight,
    };
  });
  const viewport = page.viewportSize();
  assert.ok(
    box.left >= 0 && box.top >= 0 && box.right <= viewport.width && box.bottom <= viewport.height,
    `${label}: the dialog sits outside the window (${box.left},${box.top} → ${box.right},${box.bottom})`,
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  return box;
}

try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  const results = [];
  for (const viewport of viewports) {
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      colorScheme: "dark",
    });
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await openDemoProject(page, { base: vite.base });
    await seedCustomField(page);
    await seedSpaces(page);
    await seedSchedules(page);
    await seedToolChest(page);
    const shell = await readShell(page, viewport.label);
    await page.locator("[data-toolchest-btn]").click();
    await page.locator(".toolchest-panel").waitFor();
    const toolChest = await page.evaluate(() => {
      const node = document.querySelector(".toolchest-panel");
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        overflow: node.scrollWidth - node.clientWidth,
      };
    });
    assert.ok(toolChest, `${viewport.label}: the Tool Chest panel is missing`);
    assert.ok(
      toolChest.left >= 0 &&
        toolChest.top >= 0 &&
        toolChest.right <= viewport.width &&
        toolChest.bottom <= viewport.height,
      `${viewport.label}: the Tool Chest panel sits outside the window`,
    );
    assert.ok(
      toolChest.overflow <= 1,
      `${viewport.label}: the Tool Chest panel clips ${toolChest.overflow}px horizontally`,
    );
    await assertDialogFits(
      page,
      `${viewport.label} Manage Tool Chest workspace`,
      async () => {
        if (!(await page.locator(".toolchest-panel").isVisible())) {
          await page.locator("[data-toolchest-btn]").click();
          await page.locator(".toolchest-panel").waitFor();
        }
        await page.locator("[data-toolchest-manage]").click();
      },
      "Manage Tool Chest",
    );
    await page.locator(".toolchest-manager-dialog").waitFor({ state: "detached" });
    await assertDialogFits(
      page,
      `${viewport.label} Raw SVG fallback results`,
      () => openRawSvgFallbackResultDialog(page),
      "SVG tool results",
    );
    if (!(await page.locator(".toolchest-panel").isVisible())) {
      await page.locator("[data-toolchest-btn]").click();
      await page.locator(".toolchest-panel").waitFor();
    }
    await page.locator('.dock-tab[data-tab="pages"]').click();
    const selectionSave = await assertDialogFits(
      page,
      `${viewport.label} Selection tool save dialog`,
      () => openSelectionToolSaveDialog(page),
      "Save as selection tool",
    );
    await page.evaluate(() => window.__gridscalr.store.clearSelection());
    void selectionSave;
    await assertMenusFit(page, viewport.label);
    const measureFlyout = await assertDialogFits(
      page,
      `${viewport.label} Measurement flyout`,
      async () => {
        await page.keyboard.press("a");
        await page.getByRole("button", { name: /New measurement options/ }).click();
      },
      "New measurement options",
    );
    await page.keyboard.press("v");
    const settings = await assertDialogFits(
      page,
      `${viewport.label} Project settings`,
      () => page.keyboard.press("Control+,"),
      "Project settings",
    );
    const fields = await assertDialogFits(
      page,
      `${viewport.label} Custom fields`,
      () => openCustomFieldsDialog(page),
      "Custom fields",
    );
    await closeReopenedSettings(page);
    const help = await assertDialogFits(page, `${viewport.label} Help`, () =>
      page.keyboard.press("F1"),
    );
    await assertDialogFits(
      page,
      `${viewport.label} Recovery center`,
      () => openRecoveryCenterFromPreferences(page),
      "Recovery center",
    );
    await page.locator(".recovery-center-dialog").waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Preferences" }).waitFor({ state: "detached" });
    await assertDialogFits(
      page,
      `${viewport.label} Report a problem`,
      () => openReportProblemDialog(page),
      "Report a problem",
    );
    await assertDialogFits(
      page,
      `${viewport.label} Project doctor`,
      () => openProjectDoctorDialog(page),
      "Project doctor",
    );
    const builder = await assertDialogFits(
      page,
      `${viewport.label} Takeoff table builder`,
      async () => {
        await openScheduleBuilder(page);
      },
      "New takeoff table",
    );
    await page.locator(".schedules-builder-window").waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);
    const csv = await assertDialogFits(
      page,
      `${viewport.label} Schedule CSV import`,
      () => openScheduleCsvImport(page),
      "Import takeoff table CSV",
    );
    await page.locator(".schedules-csv-modal").waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);
    // The unified takeoff workspace views in both locales; the view is
    // selected by helper index so the check does not depend on translated labels.
    let spaces;
    const openWorkspaceViews = (locale) => [
      ["Objects", () => openTakeoffSettings(page, 0)],
      ["Fields", () => openTakeoffSettings(page, 1)],
      ["Schedules", () => openTakeoffSettings(page, 2)],
      ["Key figures", () => openTakeoffSettings(page, 3)],
      ["Order", () => openOrderWorkspace(page)],
      ["Spaces", () => openSpacesRegister(page, captureLabels(locale))],
    ];
    for (const [name, open] of openWorkspaceViews("en")) {
      const box = await assertWorkspaceFits(
        page,
        `${viewport.label} Takeoff workspace ${name}`,
        open,
      );
      if (name === "Spaces") spaces = box;
    }
    await openTakeoffSettings(page, 0);
    await assertObjectsActionsReachable(page, `${viewport.label} Takeoff workspace Objects (en)`);
    await closeTakeoffWorkspace(page);
    // The same views with the Swedish catalog active.
    await setLanguage(page, "sv");
    for (const [name, open] of openWorkspaceViews("sv")) {
      await assertWorkspaceFits(page, `${viewport.label} Takeoff workspace ${name} (sv)`, open);
    }
    await openTakeoffSettings(page, 0);
    await assertObjectsActionsReachable(page, `${viewport.label} Takeoff workspace Objects (sv)`);
    await closeTakeoffWorkspace(page);
    await setLanguage(page, "en");
    await openSummaryTab(page);
    const summaryShell = await readShell(page, `${viewport.label} Takeoff tab`);
    const placement = await assertDialogFits(
      page,
      `${viewport.label} Place takeoff table`,
      () => openSchedulePlacementDialog(page),
      "Place takeoff table on drawing",
    );
    await page.locator(".schedules-placement-window").waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);
    await openPlacedTableInspector(page);
    const inspector = await page.evaluate(() => {
      const node = document.querySelector(".selection-section");
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return {
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        overflow: node.scrollWidth - node.clientWidth,
      };
    });
    assert.ok(inspector, `${viewport.label}: the placed-table inspector section is missing`);
    assert.ok(
      inspector.overflow <= 1,
      `${viewport.label}: the placed-table inspector clips ${inspector.overflow}px`,
    );
    assert.ok(
      inspector.right <= viewport.width,
      `${viewport.label}: the placed-table inspector overflows the window horizontally`,
    );
    assert.deepEqual(pageErrors, [], `${viewport.label}: the UI-scale check raised page errors`);
    results.push({
      scale: viewport.label,
      viewport: `${viewport.width}×${viewport.height}`,
      canvas: shell.canvas?.width,
      measureFlyout: `${measureFlyout.left},${measureFlyout.top}–${measureFlyout.right},${measureFlyout.bottom}`,
      settings: `${settings.left},${settings.top}–${settings.right},${settings.bottom}`,
      fields: `${fields.left},${fields.top}–${fields.right},${fields.bottom}`,
      spaces: `${spaces.left},${spaces.top}–${spaces.right},${spaces.bottom}`,
      help: `${help.left},${help.top}–${help.right},${help.bottom}`,
      builder: `${builder.left},${builder.top}–${builder.right},${builder.bottom}`,
      csv: `${csv.left},${csv.top}–${csv.right},${csv.bottom}`,
      placement: `${placement.left},${placement.top}–${placement.right},${placement.bottom}`,
      inspector: `${inspector.right},${inspector.bottom}`,
      summaryCanvas: summaryShell.canvas?.width ?? 0,
    });
    await page.close();
  }
  for (const result of results) {
    console.log(
      `UI scale ${result.scale} (${result.viewport} CSS px): canvas ${result.canvas}px, ` +
        `Measurement flyout ${result.measureFlyout}, Project settings ${result.settings}, ` +
        `Custom fields ${result.fields}, Spaces ${result.spaces}, Help ${result.help}, ` +
        `Schedule CSV ${result.csv}, Place takeoff table ${result.placement}, no overflow.`,
    );
  }
  console.log(
    `UI-scale check passed: ${viewports.length} scales, menus and dialogs stay reachable.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (vite) await vite.stop();
}
