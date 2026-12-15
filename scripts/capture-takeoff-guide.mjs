import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { captureLabels } from "./docs-capture-labels.mjs";
import {
  launchBrowser,
  openDemoProject,
  openSummaryTab,
  repoRoot,
  setLanguage,
  settlePage,
  startVite,
  waitForApp,
  waitForToastsGone,
} from "./ui-harness.mjs";

/**
 * Captures the Swedish built-guide screenshots (#552) from the real browser
 * app, walking the beginner journey: wizard -> measure -> room chip ->
 * Markups exclusion -> Mängd lenses -> trace -> placed table.
 * `npm run guide:capture` (sv) or `--locale en --out <dir>` for loop runs.
 * Drawing uses real pointer gestures; store writes are only the docs
 * capture's setup writes (snap off, framing). Each step logs visible text.
 */

const localeIndex = process.argv.indexOf("--locale");
const locale = localeIndex >= 0 ? process.argv[localeIndex + 1] : "sv";
const outIndex = process.argv.indexOf("--out");
const outputDir = resolve(
  outIndex >= 0 ? process.argv[outIndex + 1] : resolve(repoRoot, "docs", "takeoff-guides", "shots"),
);
const labels = captureLabels(locale);
const port = Number(process.env.GRIDSCALR_GUIDE_PORT ?? 1437);

let vite;
let browser;

function logStep(name, text) {
  const compact = (text ?? "").replace(/\s+/g, " ").trim().slice(0, 900);
  console.log(`\n=== ${name} ===\n${compact}`);
}

async function main() {
  await mkdir(outputDir, { recursive: true });
  vite = await startVite({ port });
  browser = await launchBrowser();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  page.on("pageerror", (error) => console.warn(`Page error: ${error.message}`));

  const shot = async (file, locator) => {
    await page.mouse.move(2, 2);
    await settlePage(page);
    await page.waitForTimeout(150);
    if (locator) await locator.screenshot({ path: resolve(outputDir, file) });
    else await page.screenshot({ path: resolve(outputDir, file) });
    console.log(`shot ${file}`);
  };
  const textOf = async (locator) => {
    try {
      return await locator.innerText({ timeout: 2000 });
    } catch {
      return "(not visible)";
    }
  };
  const items = () =>
    page.evaluate(() =>
      window.__gridscalr.store.project.layers.flatMap((layer) =>
        layer.items.map((item) => ({
          id: item.id,
          kind: item.kind,
          categoryId: item.categoryId ?? null,
          countType: item.countType ?? null,
          spaceId: item.spaceId ?? null,
          excluded: Boolean(item.excludedFromTakeoff),
          label: item.label ?? null,
        })),
      ),
    );
  const canvasBox = async () => page.locator("#canvas-interaction").boundingBox();
  const dragPage = async (start, end) => {
    const box = await canvasBox();
    const toScreen = async (point) => {
      const local = await page.evaluate(
        (value) => window.__gridscalr.canvas.pageToScreen(value),
        point,
      );
      return { x: box.x + local.x, y: box.y + local.y };
    };
    const from = await toScreen(start);
    const to = await toScreen(end);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let index = 1; index <= 8; index += 1) {
      await page.mouse.move(
        from.x + ((to.x - from.x) * index) / 8,
        from.y + ((to.y - from.y) * index) / 8,
      );
    }
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  const clickPage = async (point) => {
    const box = await canvasBox();
    const local = await page.evaluate(
      (value) => window.__gridscalr.canvas.pageToScreen(value),
      point,
    );
    await page.mouse.click(box.x + local.x, box.y + local.y);
    await page.waitForTimeout(200);
  };

  if (locale !== "en") {
    await page.goto(vite.base, { waitUntil: "domcontentloaded" });
    await page.locator(".app-shell").waitFor();
    await setLanguage(page, locale);
  }
  await openDemoProject(page, { base: vite.base, labels });
  await page.evaluate(() => {
    window.__gridscalr.store.project.settings.snapToGeometry = false;
  });
  const beforeIds = new Set((await items()).map((item) => item.id));

  const summary = await openSummaryTab(page);
  logStep("takeoff tab head", await textOf(summary.locator(".schedules-head-wrap")));
  await summary.locator(".schedules-new-job").click();
  const wizard = page.locator(".takeoff-template-wizard-modal");
  await wizard.waitFor();
  await wizard.locator('[data-template-id="factory_doors_floor"]').click();
  await page.waitForTimeout(200);
  logStep("wizard step1 selected", await textOf(wizard));
  await shot("01-wizard-step1.png", wizard);
  await wizard.locator('[data-action="next"]').click();
  await page.waitForTimeout(300);
  logStep("wizard step2", await textOf(wizard));
  await shot("02-wizard-step2.png", wizard);
  const conflictRadios = wizard.locator('[data-wizard-conflicts] input[type="radio"]');
  if ((await conflictRadios.count()) > 0) {
    logStep("wizard conflicts present", await textOf(wizard.locator("[data-wizard-conflicts]")));
    await conflictRadios.first().check();
    await page.waitForTimeout(200);
  }
  await wizard.locator('[data-action="start"]').click();
  await wizard.waitFor({ state: "detached" });
  await waitForToastsGone(page).catch(() => undefined);
  logStep(
    "after wizard start",
    await page.evaluate(() => {
      const project = window.__gridscalr.store.project;
      return JSON.stringify({
        categories: project.categories.map((c) => c.name),
        countTypes: project.countTypes.map((c) => c.id),
        schedules: project.schedules.map((s) => s.name),
        templates: (project.takeoffTemplates ?? []).map((t) => t.name),
        tableWidthMm: project.settings.quantity.tableWidthMm ?? null,
      });
    }),
  );

  // 2) Measure: two rectangle floor areas, then two door counts, via the
  //    real tools and the measurement flyout.
  await page.keyboard.press("Control+0");
  await page.keyboard.press("a");
  await page.getByRole("button", { name: labels.newMeasurementOptionsPattern }).click();
  const flyout = page.getByRole("dialog", { name: labels.newMeasurementOptions });
  await flyout.waitFor();
  await flyout.locator('[data-shape="rectangle"]').click();
  const categorySelect = flyout.getByLabel(/^(Kategori|Category)$/);
  const floorOption = project_floor_value(await categorySelect.innerHTML());
  if (floorOption) await categorySelect.selectOption(floorOption);
  logStep("area flyout after rectangle+Floor", await textOf(flyout));
  await page.keyboard.press("Escape");
  await flyout.waitFor({ state: "detached" }).catch(() => undefined);

  await dragPage({ x: 250, y: 150 }, { x: 450, y: 300 });
  await dragPage({ x: 500, y: 350 }, { x: 680, y: 500 });
  await page.keyboard.press("c");
  await page.getByRole("button", { name: labels.newMeasurementOptionsPattern }).click();
  const countFlyout = page.getByRole("dialog", { name: labels.newMeasurementOptions });
  await countFlyout.waitFor();
  const typeSelect = countFlyout.getByLabel(/^(Objekttyp|Object type|Typ|Type)$/).first();
  await typeSelect.selectOption("door").catch(async () => {
    logStep("count flyout", await textOf(countFlyout));
    throw new Error("could not select door count type in flyout");
  });
  logStep("count flyout after door", await textOf(countFlyout));
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+0");
  await clickPage({ x: 320, y: 210 });
  await clickPage({ x: 560, y: 420 });

  const afterMeasure = await items();
  const newItems = afterMeasure.filter((item) => !beforeIds.has(item.id));
  logStep("new items after measuring", JSON.stringify(newItems, null, 1));
  const newAreas = newItems.filter((item) => item.kind === "area");
  const newCounts = newItems.filter((item) => item.kind === "count");
  if (newAreas.length < 2) throw new Error(`expected 2 new areas, got ${newAreas.length}`);
  if (newCounts.length < 1) throw new Error(`expected new door counts, got ${newCounts.length}`);
  const excludedArea = newAreas.find((item) => !item.excluded) ?? newAreas[0];
  const chipArea = newAreas.find((item) => item.id !== excludedArea.id) ?? newAreas[0];

  await page.keyboard.press("v");
  await page.evaluate((itemId) => {
    const store = window.__gridscalr.store;
    for (const layer of store.project.layers) {
      if (layer.items.some((item) => item.id === itemId)) {
        store.setSelection({ layerId: layer.id, itemId });
        return;
      }
    }
  }, chipArea.id);
  await waitForApp(page);
  // The suggestion chip only exists in Egenskaper, never on the canvas.
  await page.locator(".inspector-tab").first().click();
  await page.waitForTimeout(400);
  logStep("inspector for chip area", await textOf(page.locator("body")));
  await page.evaluate(() => {
    const store = window.__gridscalr.store;
    const host = document.querySelector("#canvas-interaction")?.getBoundingClientRect();
    if (!host) return;
    const zoom = 0.85;
    store.setView(zoom, host.width / 2 - 450 * zoom, host.height / 2 - 330 * zoom);
  });
  await page.waitForTimeout(400);
  await shot("03-canvas-after-start.png");
  const chip = page.locator(".spaces-suggestion-chip").first();
  if ((await chip.count()) > 0) {
    logStep("room suggestion chip", await textOf(chip));
    await shot("04-inspector-chip.png", chip);
  } else {
    console.log("FRICTION: no room suggestion chip for the selected new area");
    await shot("04-inspector-chip.png", page.locator(".inspector").first());
  }

  // 3) Markups: select the second new area and exclude it in bulk.
  await page.keyboard.press("Control+l");
  const markups = page.locator(".markups-panel");
  await markups.waitFor({ state: "visible" });
  await markups.locator(`[data-item-id="${excludedArea.id}"]`).click();
  await page.waitForTimeout(300);
  logStep("markups before exclude", await textOf(markups));
  await shot("05-markups-bulk.png");
  await markups.locator(".markups-exclude-takeoff").click();
  await page.waitForTimeout(400);
  await waitForToastsGone(page).catch(() => undefined);
  const excludedNow = (await items()).find((item) => item.id === excludedArea.id);
  logStep("excluded area state", JSON.stringify(excludedNow));
  if (!excludedNow?.excluded) throw new Error("bulk exclude did not flag the area");
  logStep("markups after exclude", await textOf(markups));
  await shot("06-markups-excluded.png");
  await page.keyboard.press("Control+l");
  await markups.waitFor({ state: "hidden" }).catch(() => undefined);

  // 4) The unified Mängd dialog: overview, lenses, trace.
  const summary2 = await openSummaryTab(page);
  await summary2.locator(".schedules-takeoff-workspace").click();
  const dialog = page.locator(".takeoff-dialog-modal");
  await dialog.waitFor();
  await page.waitForTimeout(400);
  logStep("mangd overview", await textOf(dialog));
  await shot("07-mangd-overview.png", dialog);
  for (const [lens, file] of [
    ["objects", "08-mangd-objects.png"],
    ["fields", "09-mangd-fields.png"],
    ["tables", "10-mangd-tables.png"],
    ["cards", "18-mangd-cards-custom.png"],
  ]) {
    await dialog.locator(`.takeoff-dialog-tab[data-lens="${lens}"]`).click();
    await page.waitForTimeout(350);
    if (lens === "cards") {
      await dialog.locator(".takeoff-custom-card-name").fill("Fönster test");
      await dialog.locator(".takeoff-custom-card-source").selectOption("window");
      await dialog.locator(".takeoff-custom-card-add").click();
      await page.waitForTimeout(350);
    }
    logStep(`mangd ${lens}`, await textOf(dialog));
    await shot(file, dialog);
  }
  await dialog.locator('.takeoff-dialog-tab[data-lens="overview"]').click();
  await page.waitForTimeout(400);
  logStep("mangd overview with custom card", await textOf(dialog));
  await shot("19-mangd-overview-custom.png", dialog);
  await dialog.locator('.takeoff-dialog-tab[data-lens="order"]').click();
  await page.waitForTimeout(400);
  logStep("mangd order", await textOf(dialog));
  await shot("11-mangd-order.png", dialog);

  // Trace the roomless Floor row: its excluded group shows the reasons.
  const floorTraceIndex = await page.locator(".quantity-order-trace").evaluateAll((buttons) => {
    const rowText = (button) => button.closest("tr")?.textContent ?? "";
    const roomless = buttons.findIndex(
      (button) =>
        rowText(button).includes("Floor") &&
        (rowText(button).includes("Inget rum") || rowText(button).includes("No room")),
    );
    if (roomless >= 0) return roomless;
    const floor = buttons.findIndex((button) => rowText(button).includes("Floor"));
    return floor >= 0 ? floor : 0;
  });
  await page.locator(".quantity-order-trace").nth(floorTraceIndex).click();
  await page.waitForTimeout(500);
  const traceRegion = page.locator(".takeoff-trace-region");
  logStep("trace region", await textOf(traceRegion));
  await shot("12-trace-reasons.png", traceRegion);
  const breakdown = page.locator(".takeoff-trace-breakdown").first();
  if ((await breakdown.count()) > 0) {
    logStep("trace breakdown", await textOf(breakdown));
    await shot("13-order-breakdown.png", breakdown);
  } else {
    console.log("FRICTION: trace has no breakdown line for the clicked row");
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" }).catch(() => undefined);
  await page.keyboard.press("Control+0");
  await page.waitForTimeout(300);
  await shot("14-trace-selection.png");

  // 5) Place the template's table on the drawing (prefilled width).
  const summary3 = await openSummaryTab(page);
  const scheduleValue = await summary3.locator(".schedules-schedule-select").evaluate((select) => {
    const option = [...select.options].find((entry) => entry.textContent.includes("Dörrar"));
    return option ? option.value : "";
  });
  if (scheduleValue) {
    await summary3.locator(".schedules-schedule-select").selectOption(scheduleValue);
    await page.waitForTimeout(300);
  } else {
    logStep(
      "takeoff picker options",
      await summary3.locator(".schedules-schedule-select").innerHTML(),
    );
  }
  await summary3.locator(".schedules-place").click();
  const placement = page.getByRole("dialog", { name: /Placera mängdschema|Place takeoff table/ });
  await placement.waitFor();
  await page.waitForTimeout(250);
  logStep("placement dialog", await textOf(placement));
  await shot("15-placement-dialog.png", placement);
  await placement.getByRole("button", { name: /^(Placera|Place)$/ }).click();
  await waitForToastsGone(page).catch(() => undefined);
  await page.evaluate(() => {
    const store = window.__gridscalr.store;
    const layer = store.project.layers.find((entry) =>
      entry.items.some((item) => item.kind === "schedule"),
    );
    const item = layer?.items.find((entry) => entry.kind === "schedule");
    if (!layer || !item) return;
    store.setPage(store.project.pages.findIndex((entry) => entry.id === item.pageId) + 1);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    const host = document.querySelector("#canvas-interaction")?.getBoundingClientRect();
    if (!host) return;
    const zoom = 1.05;
    const center = {
      x: (item.points[0].x + item.points[1].x) / 2,
      y: (item.points[0].y + item.points[1].y) / 2,
    };
    store.setView(zoom, host.width / 2 - center.x * zoom, host.height / 2 - center.y * zoom);
  });
  await page.waitForTimeout(600);
  logStep(
    "placed schedule items",
    JSON.stringify((await items()).filter((item) => item.kind === "schedule")),
  );
  await shot("16-placed-table.png");
  // Closeup clip: the three-row table is a thin strip at fit framing.
  const tableClip = await page.evaluate(() => {
    const store = window.__gridscalr.store;
    const layer = store.project.layers.find((entry) =>
      entry.items.some((item) => item.kind === "schedule"),
    );
    const item = layer?.items.find((entry) => entry.kind === "schedule");
    const host = document.querySelector("#canvas-interaction")?.getBoundingClientRect();
    if (!item || !host) return null;
    const a = window.__gridscalr.canvas.pageToScreen(item.points[0]);
    const b = window.__gridscalr.canvas.pageToScreen(item.points[1]);
    const pad = 12;
    return {
      x: Math.max(0, host.left + Math.min(a.x, b.x) - pad),
      y: Math.max(0, host.top + Math.min(a.y, b.y) - pad),
      width: Math.abs(b.x - a.x) + pad * 2,
      height: Math.abs(b.y - a.y) + pad * 2,
    };
  });
  if (tableClip && tableClip.width > 40 && tableClip.height > 20) {
    await page.screenshot({
      path: resolve(outputDir, "17-placed-table-closeup.png"),
      clip: tableClip,
    });
    console.log("shot 17-placed-table-closeup.png");
  }

  // 5b) Steel "after" proof of readable dialog tables and borders (#557):
  //     the Objekt lens (the bad example before the fix), Beställning and the
  //     Översikt cards, still in the default Steel theme.
  const summarySteelAfter = await openSummaryTab(page);
  await summarySteelAfter.locator(".schedules-takeoff-workspace").click();
  const steelAfterDialog = page.locator(".takeoff-dialog-modal");
  await steelAfterDialog.waitFor();
  await steelAfterDialog.locator('.takeoff-dialog-tab[data-lens="objects"]').click();
  await page.waitForTimeout(400);
  logStep("mangd objects (steel, after)", await textOf(steelAfterDialog));
  await shot("25-mangd-objects-after-steel.png", steelAfterDialog);
  await steelAfterDialog.locator('.takeoff-dialog-tab[data-lens="order"]').click();
  await page.waitForTimeout(400);
  logStep("mangd order (steel, after)", await textOf(steelAfterDialog));
  await shot("26-mangd-order-after-steel.png", steelAfterDialog);
  await steelAfterDialog.locator('.takeoff-dialog-tab[data-lens="overview"]').click();
  await page.waitForTimeout(400);
  logStep("mangd overview (steel, after)", await textOf(steelAfterDialog));
  await shot("27-mangd-overview-after-steel.png", steelAfterDialog);
  await page.keyboard.press("Escape");
  await steelAfterDialog.waitFor({ state: "detached" }).catch(() => undefined);

  // 6) Light-theme proof of the dialog surface hierarchy (#554): the same
  //    Mängd dialog in Light Green, after the Preferences theme switch.
  await page.locator('.menu-trigger[data-menu="settings"]').click();
  await page.getByRole("menuitem", { name: labels.preferencesMenuItem, exact: true }).click();
  const preferences = page.getByRole("dialog", { name: labels.preferencesDialog });
  await preferences.waitFor();
  await preferences.getByLabel(labels.themeLabel).selectOption("light-green");
  await page.waitForTimeout(250);
  logStep("preferences in light-green", await textOf(preferences));
  await page.keyboard.press("Escape");
  await preferences.waitFor({ state: "detached" }).catch(() => undefined);
  const summaryLight = await openSummaryTab(page);
  await summaryLight.locator(".schedules-takeoff-workspace").click();
  const lightDialog = page.locator(".takeoff-dialog-modal");
  await lightDialog.waitFor();
  await page.waitForTimeout(400);
  logStep("mangd overview (light-green)", await textOf(lightDialog));
  await shot("20-mangd-overview-light.png", lightDialog);
  await lightDialog.locator('.takeoff-dialog-tab[data-lens="order"]').click();
  await page.waitForTimeout(400);
  logStep("mangd order (light-green)", await textOf(lightDialog));
  await shot("21-mangd-order-light.png", lightDialog);
  await page.keyboard.press("Escape");
  await lightDialog.waitFor({ state: "detached" }).catch(() => undefined);

  // 7) Navy proof of the shared fixed dark dialog ramp (#556): the same
  //    Mängd dialog and the Markups panel in Navy, after the Preferences
  //    theme switch. Steel (the shots above) is unchanged by the ramp.
  await page.locator('.menu-trigger[data-menu="settings"]').click();
  await page.getByRole("menuitem", { name: labels.preferencesMenuItem, exact: true }).click();
  const navyPreferences = page.getByRole("dialog", { name: labels.preferencesDialog });
  await navyPreferences.waitFor();
  await navyPreferences.getByLabel(labels.themeLabel).selectOption("navy");
  await page.waitForTimeout(250);
  logStep("preferences in navy", await textOf(navyPreferences));
  await page.keyboard.press("Escape");
  await navyPreferences.waitFor({ state: "detached" }).catch(() => undefined);
  const summaryNavy = await openSummaryTab(page);
  await summaryNavy.locator(".schedules-takeoff-workspace").click();
  const navyDialog = page.locator(".takeoff-dialog-modal");
  await navyDialog.waitFor();
  await page.waitForTimeout(400);
  logStep("mangd overview (navy)", await textOf(navyDialog));
  await shot("22-mangd-overview-navy.png", navyDialog);
  await navyDialog.locator('.takeoff-dialog-tab[data-lens="order"]').click();
  await page.waitForTimeout(400);
  logStep("mangd order (navy)", await textOf(navyDialog));
  await shot("23-mangd-order-navy.png", navyDialog);
  await page.keyboard.press("Escape");
  await navyDialog.waitFor({ state: "detached" }).catch(() => undefined);
  await page.keyboard.press("Control+l");
  const navyMarkups = page.locator(".markups-panel");
  await navyMarkups.waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  logStep("markups (navy)", await textOf(navyMarkups));
  await shot("24-markups-navy.png");

  // 8) Navy and Slate "after" proof of readable dialog tables and borders
  //    (#557): the same three Mängd views in Navy (ramp still active), then
  //    in Slate, where the card/box border lines were barely visible.
  const summaryNavyAfter = await openSummaryTab(page);
  await summaryNavyAfter.locator(".schedules-takeoff-workspace").click();
  const navyAfterDialog = page.locator(".takeoff-dialog-modal");
  await navyAfterDialog.waitFor();
  await navyAfterDialog.locator('.takeoff-dialog-tab[data-lens="objects"]').click();
  await page.waitForTimeout(400);
  logStep("mangd objects (navy, after)", await textOf(navyAfterDialog));
  await shot("28-mangd-objects-after-navy.png", navyAfterDialog);
  await navyAfterDialog.locator('.takeoff-dialog-tab[data-lens="order"]').click();
  await page.waitForTimeout(400);
  logStep("mangd order (navy, after)", await textOf(navyAfterDialog));
  await shot("29-mangd-order-after-navy.png", navyAfterDialog);
  await navyAfterDialog.locator('.takeoff-dialog-tab[data-lens="overview"]').click();
  await page.waitForTimeout(400);
  logStep("mangd overview (navy, after)", await textOf(navyAfterDialog));
  await shot("30-mangd-overview-after-navy.png", navyAfterDialog);
  await page.keyboard.press("Escape");
  await navyAfterDialog.waitFor({ state: "detached" }).catch(() => undefined);

  await page.locator('.menu-trigger[data-menu="settings"]').click();
  await page.getByRole("menuitem", { name: labels.preferencesMenuItem, exact: true }).click();
  const slatePreferences = page.getByRole("dialog", { name: labels.preferencesDialog });
  await slatePreferences.waitFor();
  await slatePreferences.getByLabel(labels.themeLabel).selectOption("slate");
  await page.waitForTimeout(250);
  logStep("preferences in slate", await textOf(slatePreferences));
  await page.keyboard.press("Escape");
  await slatePreferences.waitFor({ state: "detached" }).catch(() => undefined);
  const summarySlate = await openSummaryTab(page);
  await summarySlate.locator(".schedules-takeoff-workspace").click();
  const slateDialog = page.locator(".takeoff-dialog-modal");
  await slateDialog.waitFor();
  await slateDialog.locator('.takeoff-dialog-tab[data-lens="objects"]').click();
  await page.waitForTimeout(400);
  logStep("mangd objects (slate, after)", await textOf(slateDialog));
  await shot("31-mangd-objects-after-slate.png", slateDialog);
  await slateDialog.locator('.takeoff-dialog-tab[data-lens="order"]').click();
  await page.waitForTimeout(400);
  logStep("mangd order (slate, after)", await textOf(slateDialog));
  await shot("32-mangd-order-after-slate.png", slateDialog);
  await slateDialog.locator('.takeoff-dialog-tab[data-lens="overview"]').click();
  await page.waitForTimeout(400);
  logStep("mangd overview (slate, after)", await textOf(slateDialog));
  await shot("33-mangd-overview-after-slate.png", slateDialog);
  await page.keyboard.press("Escape");
  await slateDialog.waitFor({ state: "detached" }).catch(() => undefined);

  console.log(`\nCapture complete: ${outputDir}`);
}

function project_floor_value(selectHtml) {
  const match = selectHtml.match(/<option[^>]*value="([^"]+)"[^>]*>(?:Floor|Golv)<\/option>/);
  return match ? match[1] : null;
}

try {
  await main();
} catch (error) {
  console.error(`Takeoff guide capture failed: ${error?.message ?? error}`);
  if (error?.stack) console.error(error.stack);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await vite?.stop();
}
