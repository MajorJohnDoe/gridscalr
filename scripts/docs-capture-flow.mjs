import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { captureLabels } from "./docs-capture-labels.mjs";
import { inspectionPhotoDataUrl } from "./docs-capture-photo.mjs";
import {
  clearSchedules,
  closeReopenedSettings,
  closeTakeoffWorkspace,
  DEMO_MEASURE_SCHEDULE_ID,
  HARNESS_SPACE_SCHEDULE_ID,
  makeReferenceProject,
  openCompareProject,
  openCustomFieldsDialog,
  openDemoProject,
  openFileSubmenu,
  openMarkupsItem,
  openOrderWorkspace,
  openPlacedTableInspector,
  openScheduleBuilder,
  openScheduleCsvImport,
  openSpacesRegister,
  openSummaryTab,
  openTakeoffSettings,
  openWorkspaceSchedule,
  seedCustomField,
  seedSchedules,
  seedSpaces,
  seedToolChest,
  setLanguage,
  settlePage,
  waitForToastsGone,
} from "./ui-harness.mjs";

/**
 * Runs the documentation screenshot flow against an open demo project.
 *
 * `base` is the browser-fallback URL of the running Vite server; `outputDir`
 * receives the PNG files. The real capture points it at
 * `docs/screenshots`; the CI dry run points it at a temporary folder and never
 * touches the committed screenshots or `manifest.json`, so a renamed UI
 * locator fails the run without rewriting documentation (F-101).
 *
 * The steps are the check: every locator, label and dialog below is what the
 * documentation pass depends on.
 *
 * `locale` ("en" default, "sv" for the Swedish set) resolves every
 * accessible name through `docs-capture-labels.mjs`; the English strings are
 * the ones this flow has always used, so the default capture is unchanged.
 * A non-English locale switches the interface language through the app's own
 * preference setter before the demo project is opened, so the welcome and
 * recovery locators already run in that language.
 */
export async function captureDocumentation(page, { outputDir, base, locale = "en" }) {
  const labels = captureLabels(locale);
  await mkdir(outputDir, { recursive: true });

  const capture = async (file) => {
    await page.mouse.move(2, 2);
    await settlePage(page);
    await page.waitForTimeout(60);
    await page.screenshot({ path: resolve(outputDir, file) });
  };

  const selectTheme = async (theme) => {
    await page.locator('.menu-trigger[data-menu="settings"]').click();
    // `exact: true` is load-bearing (#494): the Swedish Preferences label
    // "Inställningar…" is a substring of "Projektinställningar…", so a
    // substring match resolves to two menu items in the Swedish capture.
    await page.getByRole("menuitem", { name: labels.preferencesMenuItem, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: labels.preferencesDialog });
    await dialog.waitFor();
    await dialog.getByLabel(labels.themeLabel).selectOption(theme);
    await page.waitForTimeout(120);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await settlePage(page);
  };

  if (locale !== "en") {
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.locator(".app-shell").waitFor();
    await setLanguage(page, locale);
  }
  await openDemoProject(page, { base, labels });
  await waitForToastsGone(page);

  await openMarkupsItem(page, "item_floor_living", "all", labels);
  await capture("hero.png");

  for (const theme of [
    "steel",
    "medium-grey",
    "light-green",
    "light-grey",
    "dark-grey",
    "navy",
    "slate",
  ]) {
    await selectTheme(theme);
    await capture(`theme-${theme}.png`);
  }
  // The Light Green Layers surfaces are the phase 10 change; show the expanded
  // measurement section in the palette that used to keep the dark inset.
  await selectTheme("light-green");
  await page.getByRole("button", { name: labels.layersButton, exact: true }).click();
  // "Measurements" is the demo project's layer name (fixture data), so this
  // filter is locale-independent; the expand/collapse accessible names are not.
  const lightMeasureLayer = page.locator(".layer-row").filter({ hasText: "Measurements" }).first();
  await lightMeasureLayer.getByRole("button", { name: labels.expandMeasurementsPattern }).click();
  await page.waitForTimeout(250);
  await capture("layers-light-green.png");
  await lightMeasureLayer.getByRole("button", { name: labels.collapseMeasurementsPattern }).click();
  await page.getByRole("button", { name: labels.pagesButton, exact: true }).click();
  await selectTheme("steel");

  await page.locator('.page-card[data-page="4"]').click();
  await page.getByRole("button", { name: labels.layersButton, exact: true }).click();
  await page.waitForTimeout(500);
  await capture("operation-card.png");
  await page.getByRole("button", { name: labels.pagesButton, exact: true }).click();
  await page.locator('.page-card[data-page="1"]').click();
  await page.waitForTimeout(300);

  await page.keyboard.press("Escape");
  await page.keyboard.press("l");
  await page.waitForTimeout(200);
  await capture("measure.png");

  await page.keyboard.press("a");
  await page.waitForTimeout(150);
  await page.getByRole("button", { name: labels.newMeasurementOptionsPattern }).click();
  const measureFlyout = page.getByRole("dialog", { name: labels.newMeasurementOptions });
  await measureFlyout.waitFor();
  await page.waitForTimeout(200);
  await capture("measure-flyout.png");
  await page.keyboard.press("Escape");
  await measureFlyout.waitFor({ state: "detached" });

  await page.keyboard.press("Escape");
  await openMarkupsItem(page, "item_cloud_dock", "draw", labels);
  await page.getByRole("button", { name: labels.layersButton, exact: true }).click();
  await page.waitForTimeout(200);
  await capture("markups.png");

  await page.evaluate(() => window.__gridscalr.store.clearSelection());
  await page.keyboard.press("a");
  const measureLayer = page.locator(".layer-row").filter({ hasText: "Measurements" }).first();
  await measureLayer.getByRole("button", { name: labels.expandMeasurementsPattern }).click();
  await page.waitForTimeout(200);
  await capture("layers.png");
  await measureLayer.getByRole("button", { name: labels.collapseMeasurementsPattern }).click();
  await page.keyboard.press("v");

  await openOrderWorkspace(page);
  const orderView = page.locator("#tws-view-order");
  await orderView.getByLabel(labels.filterQuantitiesByPage).selectOption("all");
  await page.waitForTimeout(150);
  await capture("quantities.png");
  await closeTakeoffWorkspace(page);
  await page.locator(".tws").waitFor({ state: "hidden" });

  await page.getByRole("menuitem", { name: labels.viewMenu }).click();
  await page.getByRole("menuitem", { name: labels.takeoffSettingsMenuItem }).click();
  const workspace = page.locator(".tws");
  await workspace.waitFor({ state: "visible" });
  await workspace.getByLabel(labels.newObjectName).waitFor();
  await workspace.getByLabel(labels.newObjectName).fill("Socket");
  await workspace.getByLabel(labels.objectType).selectOption("count");
  await workspace.getByRole("button", { name: labels.addObject, exact: true }).click();
  await workspace.getByLabel(labels.countTypeNameFor("Socket")).waitFor();
  await workspace.getByLabel(labels.countTypeNameFor("Socket")).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await capture("takeoff-settings-objects.png");
  await closeTakeoffWorkspace(page);

  await page.getByRole("menuitem", { name: labels.fileMenu }).click();
  await page.getByRole("menuitem", { name: labels.exportGroupPattern }).click();
  await page.getByRole("menuitem", { name: labels.exportDrawingMenuItem }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("checkbox", { name: labels.legendPattern }).check();
  await page.waitForTimeout(300);
  await capture("export.png");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });

  await page.evaluate(() => window.__gridscalr.app.openPackageDialogForDocs());
  await page.getByRole("dialog", { name: labels.packageDialog }).waitFor();
  await page.waitForTimeout(250);
  await capture("package.png");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });

  await page.keyboard.press("Control+l");
  const markupsPanel = page.locator(".markups-panel");
  await markupsPanel.waitFor({ state: "visible" });
  // Saved view names are demo-project data, identical in both locales.
  await markupsPanel.getByLabel(labels.markupsView).selectOption({ label: "Room review" });
  await markupsPanel.locator('[data-item-id="item_floor_living"] .markups-item-label').click();
  await markupsPanel.locator(".markups-table-wrap").evaluate((node) => {
    node.scrollTop = 0;
  });
  await page.waitForTimeout(250);
  await capture("markups-list.png");

  await markupsPanel.getByRole("button", { name: labels.columnsButton }).click();
  const countColumns = page.getByRole("dialog");
  await countColumns.waitFor();
  await countColumns.getByLabel(labels.countTypeColumn).check();
  await countColumns.getByRole("button", { name: labels.applyButton }).click();
  await countColumns.waitFor({ state: "detached" });
  await markupsPanel.getByLabel(labels.groupMarkups).selectOption("count-type");
  await page.waitForTimeout(250);
  await capture("count-schedule.png");

  if (await page.locator(".dialog-layer").count()) {
    await page.keyboard.press("Escape");
    await page.locator(".dialog-layer").waitFor({ state: "detached" });
  }

  await markupsPanel.getByLabel(labels.markupsView).selectOption({ label: "Symbols & status" });
  await page.waitForTimeout(250);
  const discardView = page.getByRole("button", { name: labels.discardChanges });
  if (await discardView.count()) await discardView.click();
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const store = window.__gridscalr.store;
    for (const layer of store.project.layers) {
      if (layer.items.some((item) => item.id === "item_symbol_extinguisher")) {
        store.setSelection({ layerId: layer.id, itemId: "item_symbol_extinguisher" });
        return;
      }
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.locator("#canvas-interaction").click({ position: { x: 8, y: 8 } });
  await page.waitForTimeout(150);
  await page.keyboard.press("b");
  await page.locator('[data-symbol-id="fire.extinguisher"]').click();
  await page.keyboard.press("Control+0");
  await page.waitForTimeout(250);
  await capture("symbols.png");
  await page.keyboard.press("Control+l");
  await markupsPanel.waitFor({ state: "hidden" });
  await page.keyboard.press("v");
  await page.evaluate(() => window.__gridscalr.store.clearSelection());
  await page.getByRole("button", { name: labels.pagesButton, exact: true }).click();
  await page.keyboard.press("Control+0");
  await page.waitForTimeout(150);
  await page.keyboard.press("Control+Shift+2");
  await page.waitForTimeout(350);
  await capture("split-view.png");
  await page.keyboard.press("Control+Shift+2");

  const referencePath = await makeReferenceProject();
  await openCompareProject(page, referencePath, labels);
  await waitForToastsGone(page);
  await page.getByRole("button", { name: labels.hideProperties }).click();
  await page.locator('.compare-mode[data-mode="overlay"]').click();
  await page.locator(".compare-opacity-input").fill("45");
  await page.locator(".compare-row").first().click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+0");
  await page.waitForTimeout(300);
  await capture("compare.png");
  await page.getByRole("button", { name: labels.closeComparison }).click();
  await page.locator(".compare-panel").waitFor({ state: "detached" });

  await page.keyboard.press("Control+Shift+f");
  await page.locator(".search-panel").waitFor();
  await page.getByLabel(labels.searchDrawingText).fill("Office");
  await page.waitForFunction(() => document.querySelectorAll(".search-result").length > 0, null, {
    timeout: 15000,
  });
  await page.locator(".search-result").first().click();
  await page.waitForTimeout(300);
  await capture("search.png");
  await page.getByRole("button", { name: labels.closeSearch }).click();
  await page.locator(".search-panel").waitFor({ state: "detached" });

  await page.evaluate(() => {
    window.__gridscalr.store.setPage(1);
    window.__gridscalr.store.setTool("select");
  });
  await page.keyboard.press("Control+0");
  await page.waitForTimeout(350);
  const calibrationPoints = await page.evaluate(() => {
    const calibration = window.__gridscalr.store.project.pages[0].state.calibration;
    if (!calibration || calibration.source !== "reference") return null;
    const host = document.querySelector("#canvas-interaction").getBoundingClientRect();
    const first = window.__gridscalr.canvas.pageToScreen(calibration.p1);
    const second = window.__gridscalr.canvas.pageToScreen(calibration.p2);
    return [
      { x: first.x + host.left, y: first.y + host.top },
      { x: second.x + host.left, y: second.y + host.top },
    ];
  });
  if (!calibrationPoints) throw new Error("Demo page 1 has no reference calibration.");
  await page.evaluate(() => window.__gridscalr.store.setTool("calibrate"));
  await page.mouse.click(calibrationPoints[0].x, calibrationPoints[0].y);
  await page.mouse.click(calibrationPoints[1].x, calibrationPoints[1].y);
  await page.getByRole("dialog").waitFor();
  await page.getByRole("dialog").getByLabel(labels.knownLength).fill("10");
  await page.waitForTimeout(250);
  await capture("calibration.png");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.evaluate(() => window.__gridscalr.store.setTool("select"));

  const embeddedPhoto = await inspectionPhotoDataUrl(page);
  if (!embeddedPhoto) throw new Error("Could not render the demo inspection image.");
  const photoBuffer = Buffer.from(embeddedPhoto.split(",")[1], "base64");
  const fileChooser = page.waitForEvent("filechooser");
  await openFileSubmenu(page, labels.importGroup, labels);
  await page.getByRole("menuitem", { name: labels.importImageMenuItem }).click();
  await (
    await fileChooser
  ).setFiles({
    name: "loading-dock-inspection.png",
    mimeType: "image/png",
    buffer: photoBuffer,
  });
  await page.waitForTimeout(700);
  await waitForToastsGone(page);
  const showProperties = page.getByRole("button", { name: labels.showProperties });
  if (await showProperties.count()) await showProperties.click();
  const imagePlacement = await page.evaluate(() => {
    const store = window.__gridscalr.store;
    const project = store.project;
    const layer = project.layers.find((candidate) =>
      candidate.items.some((item) => item.kind === "image"),
    );
    const item = layer?.items.find((candidate) => candidate.kind === "image");
    if (!layer || !item) return false;
    const width = item.points[1].x - item.points[0].x;
    const height = item.points[1].y - item.points[0].y;
    const center = { x: 860, y: 610 };
    store.mutate((next) => {
      const target = next.layers
        .find((candidate) => candidate.id === layer.id)
        ?.items.find((candidate) => candidate.id === item.id);
      if (!target) return;
      target.points = [
        { x: center.x - width / 2, y: center.y - height / 2 },
        { x: center.x + width / 2, y: center.y + height / 2 },
      ];
    }, "change");
    store.setSelection({ layerId: layer.id, itemId: item.id });
    return true;
  });
  if (!imagePlacement) throw new Error("Could not place the embedded inspection image.");
  await page.waitForTimeout(350);
  await capture("images.png");
  await page.keyboard.press("Control+z");
  await waitForToastsGone(page);

  await page.locator('.menu-trigger[data-menu="settings"]').click();
  // Exact match required, see selectTheme above.
  await page.getByRole("menuitem", { name: labels.preferencesMenuItem, exact: true }).click();
  const preferencesDialog = page.getByRole("dialog", { name: labels.preferencesDialog });
  await preferencesDialog.waitFor();
  await preferencesDialog.getByRole("tab", { name: labels.preferencesData, exact: true }).click();
  await page.waitForTimeout(250);
  await capture("preferences-data.png");
  await preferencesDialog.getByRole("button", { name: labels.openRecoveryCenter }).click();
  const recoveryCenter = page.getByRole("dialog", { name: labels.recoveryCenterDialog });
  await recoveryCenter.waitFor();
  await page.waitForTimeout(250);
  await capture("recovery-center.png");
  await page.keyboard.press("Escape");
  await recoveryCenter.waitFor({ state: "detached" });
  await preferencesDialog.waitFor();
  await page.keyboard.press("Escape");
  await preferencesDialog.waitFor({ state: "detached" });

  const statusChip = page.getByRole("button", { name: labels.statusChipPattern });
  await statusChip.click();
  const statusPopover = page.locator(".status-popover");
  await statusPopover.waitFor();
  await page.waitForTimeout(250);
  await capture("status-popover.png");
  await page.keyboard.press("Escape");
  await statusPopover.waitFor({ state: "detached" });

  await page.keyboard.press("F1");
  const helpDialog = page.getByRole("dialog");
  await helpDialog.waitFor();
  await helpDialog.getByRole("tab", { name: labels.helpWorkflowsTab }).click();
  const helpSearch = helpDialog.getByLabel(labels.helpSearch);
  await helpSearch.fill(labels.helpSearchQuery);
  await page.waitForTimeout(150);
  if ((await helpDialog.locator(".help-search-result").count()) === 0) {
    throw new Error("Help search found no result for the capture query.");
  }
  await helpSearch.fill("");
  await page.waitForTimeout(150);
  await capture("workflows-help.png");

  const helpImage = helpDialog.locator(".help-figure img").first();
  if ((await helpImage.count()) > 0) {
    await helpImage.scrollIntoViewIfNeeded();
    await helpImage.click();
    await page.locator(".help-lightbox").waitFor();
    await page.locator(".help-lightbox-close").click();
    await page.locator(".help-lightbox").waitFor({ state: "detached" });
  }
  await page.keyboard.press("Escape");
  await helpDialog.waitFor({ state: "detached" });

  // Drift Slice 1 surfaces. The bundled demo ships the property registers, so
  // the seed helpers only top up the card sources, the space takeoff table and the
  // placed table the demo does not carry. They go through the store exactly
  // like the browser gates do.
  await seedCustomField(page);
  await seedSpaces(page);
  await seedSchedules(page);

  const fieldsDialog = await openCustomFieldsDialog(page, labels);
  await page.waitForTimeout(250);
  await capture("fields.png");
  await page.keyboard.press("Escape");
  await fieldsDialog.waitFor({ state: "detached" });
  await closeReopenedSettings(page);

  await page.evaluate(() => {
    const store = window.__gridscalr.store;
    for (const layer of store.project.layers) {
      if (layer.items.some((item) => item.id === "item_floor_living")) {
        store.setSelection({ layerId: layer.id, itemId: "item_floor_living" });
        return;
      }
    }
  });
  await settlePage(page);
  await page.getByRole("button", { name: labels.applyFieldSet }).click();
  await page.waitForTimeout(250);
  await page
    .getByRole("heading", { name: labels.fieldsHeading, exact: true })
    .last()
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await capture("fields-inspector.png");
  await waitForToastsGone(page);

  const spacesWorkspace = await openSpacesRegister(page, labels);
  await spacesWorkspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
  await page.waitForTimeout(250);
  await capture("spaces.png");
  await closeTakeoffWorkspace(page);
  await spacesWorkspace.waitFor({ state: "hidden" });

  const summary = await openSummaryTab(page);
  await summary.locator(".schedules-schedule-select").selectOption(HARNESS_SPACE_SCHEDULE_ID);
  await page.waitForTimeout(350);
  await capture("takeoff-tab.png");

  await summary.locator(".schedules-schedule-select").selectOption(DEMO_MEASURE_SCHEDULE_ID);
  await page.waitForTimeout(250);
  const builderWorkspace = await openWorkspaceSchedule(page, DEMO_MEASURE_SCHEDULE_ID);
  await builderWorkspace.locator("#tws-sched-edit").click();
  const builder = page.getByRole("dialog", { name: labels.editTakeoffTableDialog });
  await builder.waitFor();
  await page.waitForTimeout(300);
  await capture("schedule-builder.png");
  await page.keyboard.press("Escape");
  await builder.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);

  await openTakeoffSettings(page, 1);
  await page.waitForTimeout(250);
  await capture("takeoff-settings-fields.png");
  await closeTakeoffWorkspace(page);

  await openTakeoffSettings(page, 2);
  await page.waitForTimeout(250);
  await capture("takeoff-settings-tables.png");
  await closeTakeoffWorkspace(page);

  await openTakeoffSettings(page, 3);
  await page.waitForTimeout(250);
  await capture("takeoff-settings-cards.png");
  await closeTakeoffWorkspace(page);

  await openPlacedTableInspector(page);
  await page.evaluate(() => {
    const store = window.__gridscalr.store;
    store.setPage(1);
    const project = store.project;
    const layer = project.layers.find((entry) =>
      entry.items.some((item) => item.id === "item_sched_harness"),
    );
    const item = layer?.items.find((entry) => entry.id === "item_sched_harness");
    if (!layer || !item) return;
    store.setSelection({ layerId: layer.id, itemId: item.id });
    const host = document.querySelector("#canvas-interaction")?.getBoundingClientRect();
    if (!host) return;
    const zoom = 2.2;
    const center = {
      x: (item.points[0].x + item.points[1].x) / 2,
      y: (item.points[0].y + item.points[1].y) / 2,
    };
    store.setView(zoom, host.width / 2 - center.x * zoom, host.height / 2 - center.y * zoom);
  });
  await page.waitForTimeout(450);
  await capture("placed-table.png");

  const csvDialog = await openScheduleCsvImport(page, labels);
  await page.waitForTimeout(300);
  await capture("schedule-csv.png");
  await page.keyboard.press("Escape");
  await csvDialog.waitFor({ state: "detached" });
  await closeTakeoffWorkspace(page);

  // The documented no-table state. The demo ships one table, so the capture
  // removes the saved tables and their placements. The compact dock preview
  // documents takeoff-preview.png; the table is then created through the
  // workspace builder so the flow needs no dock preview-create button that
  // L3c2b removes. Final docs screenshot content/manifest recapture is
  // deferred to L5.
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--inspector-w", "420px");
  });
  await clearSchedules(page);
  await openSummaryTab(page);
  await page.waitForTimeout(350);
  await capture("takeoff-preview.png");
  const standardBuilder = await openScheduleBuilder(page);
  await standardBuilder.locator(".schedules-builder-save").click();
  await waitForToastsGone(page);
  await page.keyboard.press("Escape");
  await standardBuilder.waitFor({ state: "detached" });
  const standardWorkspace = page.locator(".tws");
  await standardWorkspace.locator("#tws-view-schedules .schedules-table-wrap").waitFor();
  await page.waitForTimeout(450);
  // The standard table lists every item, drawings first. Scroll to its measured
  // rows so the capture shows the Count, Unit and Value columns with data.
  await page.evaluate(() => {
    const wrap = document.querySelector(".tws-view-schedules .schedules-table-wrap");
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
  });
  await page.waitForTimeout(500);
  await capture("takeoff-standard-table.png");
  await closeTakeoffWorkspace(page);
  await page.keyboard.press("Control+Alt+s");
  await page.locator(".schedules-panel").waitFor({ state: "detached" });

  // The Manage Tool Chest workspace, seeded with real image, SVG and
  // selection tools so the library gallery, filter tree and inspector are real.
  await seedToolChest(page);
  await page.locator("[data-toolchest-btn]").click();
  await page.locator(".toolchest-panel").waitFor();
  await page.locator("[data-toolchest-manage]").click();
  const managerDialog = page.locator(".toolchest-manager-dialog");
  await managerDialog.waitFor();
  await managerDialog.locator(".mgr-tool-card").first().waitFor();
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".toolchest-manager-dialog img")].every(
      (image) => image.complete,
    ),
  );
  await page.waitForTimeout(350);
  await capture("tool-chest-manager.png");
  await page.keyboard.press("Escape");
  await managerDialog.waitFor({ state: "detached" });
}
