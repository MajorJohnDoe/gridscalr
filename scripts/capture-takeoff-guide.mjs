import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { captureLabels } from "./docs-capture-labels.mjs";
import {
  closeTakeoffWorkspace,
  launchBrowser,
  openDemoProject,
  openSummaryTab,
  openWorkspaceSchedule,
  repoRoot,
  setLanguage,
  settlePage,
  startVite,
  waitForApp,
  waitForToastsGone,
} from "./ui-harness.mjs";

/**
 * Captures the Swedish built-guide screenshots (#552, refreshed in #686 L5g)
 * from the real browser app, walking the beginner journey: wizard -> measure ->
 * room chip -> Markups exclusion -> Mängdningsarbetsyta
 * (Mängdscheman/Definitioner/Utrymmen/Beställning) -> Radens underlag trace ->
 * placed table -> compact read-only dock. `npm run guide:capture` (sv) or
 * `--locale en --out <dir>` for loop runs. Drawing uses real pointer gestures;
 * store writes are only the docs capture's setup writes (snap off, framing).
 * Each step logs visible text.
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
  const openWorkspace = async () => {
    const summary = await openSummaryTab(page);
    await summary.locator(".schedules-takeoff-workspace").click();
    const workspace = page.locator(".tws");
    await workspace.waitFor({ state: "visible" });
    return workspace;
  };
  const selectWorkspaceTab = async (workspace, view) => {
    await workspace.locator(`#tws-tab-${view}`).click();
    await workspace.locator(`[data-tws-view="${view}"]`).waitFor({ state: "visible" });
  };
  const selectDefinitions = async (workspace, section) => {
    if (!(await workspace.locator(".tws-view-definitions").isVisible())) {
      await selectWorkspaceTab(workspace, "definitions");
    }
    await workspace.locator(`[data-defs-section="${section}"]`).click();
    await workspace.locator(`.takeoff-${section}`).waitFor({ state: "visible" });
  };
  const closeWorkspace = async (workspace) => {
    if (!(await closeTakeoffWorkspace(page))) {
      throw new Error("workspace Back control should be available");
    }
    await workspace.waitFor({ state: "hidden" });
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

  const templateWorkspace = await openWorkspace();
  logStep(
    "takeoff workspace schedules",
    await textOf(templateWorkspace.locator("#tws-view-schedules")),
  );
  await templateWorkspace.locator("#tws-sched-wizard").click();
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
    // Choosing a conflict re-renders the conflict list, so set the radio and
    // fire its change handler in one browser task instead of a locator click.
    await conflictRadios.first().evaluate((input) => {
      input.checked = true;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForTimeout(200);
  }
  await wizard.locator('[data-action="start"]').click();
  await wizard.waitFor({ state: "detached" });
  await closeWorkspace(templateWorkspace);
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

  // 4) The unified workspace: Mängdscheman, Definitioner, Utrymmen and Beställning.
  const workspace = await openWorkspace();
  await page.waitForTimeout(400);
  logStep("mangd workspace (Mängdscheman)", await textOf(workspace));
  await shot("07-workspace-schedules.png", workspace);

  await selectDefinitions(workspace, "objects");
  await page.waitForTimeout(350);
  logStep("mangd definitions objects", await textOf(workspace));
  await shot("08-definitions-objects.png", workspace);

  await selectDefinitions(workspace, "fields");
  await page.waitForTimeout(350);
  logStep("mangd definitions fields", await textOf(workspace));
  await shot("09-definitions-fields.png", workspace);

  await selectDefinitions(workspace, "cards");
  await workspace.locator(".tws-cards-add").click();
  await workspace.locator(".tws-cards-add-form").waitFor({ state: "visible" });
  await workspace.locator(".takeoff-custom-card-name").fill("Fönster test");
  await workspace.locator(".takeoff-custom-card-source").selectOption("window");
  await workspace.locator(".takeoff-custom-card-add").click();
  await workspace.locator(".tws-cards-custom-list [data-custom-card-id]").waitFor();
  await page.waitForTimeout(350);
  logStep("mangd definitions key figures with custom card", await textOf(workspace));
  await shot("10-definitions-key-figures.png", workspace);

  // 4b) The compact read-only Mängdning dock (Ctrl+Alt+S) with the custom key
  //     figure; opening it writes nothing and it has no create/place/export
  //     actions or filter chips.
  await closeWorkspace(workspace);
  const summary = await openSummaryTab(page);
  await page.waitForTimeout(350);
  logStep("mangd dock", await textOf(summary));
  await shot("11-dock-preview.png");
  await page.keyboard.press("Control+Alt+s");
  await summary.waitFor({ state: "detached" }).catch(() => undefined);

  const workspaceViews = await openWorkspace();
  await selectWorkspaceTab(workspaceViews, "spaces");
  await page.waitForTimeout(400);
  logStep("mangd spaces", await textOf(workspaceViews));
  await shot("12-workspace-spaces.png", workspaceViews);

  await selectWorkspaceTab(workspaceViews, "order");
  await page.waitForTimeout(400);
  logStep("mangd order", await textOf(workspaceViews));
  await shot("13-workspace-order.png", workspaceViews);

  // Trace the roomless Floor row: its excluded group shows the reasons.
  const orderTraceButtons = workspaceViews.locator("#tws-view-order .quantity-order-trace");
  await orderTraceButtons.first().waitFor({ state: "visible" });
  const floorTraceIndex = await orderTraceButtons.evaluateAll((buttons) => {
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
  await orderTraceButtons.nth(floorTraceIndex).click();
  await page.waitForTimeout(500);
  const traceRegion = workspaceViews.locator(".takeoff-trace-region").first();
  logStep("trace region", await textOf(traceRegion));
  await shot("14-order-trace.png", traceRegion);
  const breakdown = workspaceViews.locator(".takeoff-trace-breakdown").first();
  if ((await breakdown.count()) > 0) {
    logStep("trace breakdown", await textOf(breakdown));
    await shot("15-order-breakdown.png", breakdown);
  } else {
    console.log("FRICTION: trace has no breakdown line for the clicked row");
  }
  await closeWorkspace(workspaceViews);
  await page.keyboard.press("Control+0");
  await page.waitForTimeout(300);
  await shot("16-trace-selection.png");

  // 5) Place the template's table on the drawing (prefilled width).
  const scheduleValue = await page.evaluate(() => {
    const schedules = window.__gridscalr.store.project?.schedules ?? [];
    const found = schedules.find(
      (entry) => entry.name.includes("Dörrar") || entry.name.includes("Doors"),
    );
    return found?.id ?? "";
  });
  let placementWorkspace;
  if (scheduleValue) {
    placementWorkspace = await openWorkspaceSchedule(page, scheduleValue);
    await page.waitForTimeout(300);
  } else {
    placementWorkspace = await openWorkspace();
    logStep("takeoff rail options", await textOf(placementWorkspace.locator(".tws-sched-rail")));
  }
  await placementWorkspace.locator("#tws-sched-place").click();
  const placement = page.getByRole("dialog", { name: /Placera mängdschema|Place takeoff table/ });
  await placement.waitFor();
  await page.waitForTimeout(250);
  logStep("placement dialog", await textOf(placement));
  await shot("17-placement-dialog.png", placement);
  await placement.getByRole("button", { name: /^(Placera|Place)$/ }).click();
  await placement.waitFor({ state: "detached" });
  await waitForToastsGone(page).catch(() => undefined);
  // Placement navigates to the target page, which already closes the workspace.
  if (await closeTakeoffWorkspace(page)) {
    await placementWorkspace.waitFor({ state: "hidden" });
  }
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
  await shot("18-placed-table.png");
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
      path: resolve(outputDir, "19-placed-table-closeup.png"),
      clip: tableClip,
    });
    console.log("shot 19-placed-table-closeup.png");
  }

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
