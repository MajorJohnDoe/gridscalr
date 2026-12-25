import assert from "node:assert/strict";
import {
  closeTakeoffWorkspace,
  launchBrowser,
  openDemoProject,
  openTakeoffDialog,
  openTakeoffSettings,
  settlePage,
  startVite,
} from "./ui-harness.mjs";

/**
 * L2 verify pass (#649): exercises Preferences, Project settings, Takeoff
 * settings and the Mängd workspace in dark and Light Green at 100/150/200 %
 * scale. Uses the real browser fallback; output is the observable evidence.
 */
const port = Number(process.env.GRIDSCALR_VERIFY_PORT ?? 1441);
/**
 * Active theme `--dialog-accent` tokens (`tokens.css` steel `#cfe2f6`,
 * `themes/light-green.css` light green `#065b48`) and the `rgb(...)` format
 * Chromium returns for `getComputedStyle(input).accentColor`.
 */
const themeAccents = {
  steel: { token: "#cfe2f6", computed: "rgb(207, 226, 246)" },
  "light-green": { token: "#065b48", computed: "rgb(6, 91, 72)" },
};
const themes = Object.keys(themeAccents);
const scales = [1, 1.5, 2];
const formatBoxes = (boxes) => boxes.map((box) => `${box.width}x${box.height}`).join(",");
let browser;
let vite;

async function assertDialogWithinViewport(page, selector, label) {
  await settlePage(page);
  const report = await page.evaluate((rootSelector) => {
    const root = document.querySelector(rootSelector);
    if (!root) return { error: "missing root" };
    if (root.querySelector(".modal")) return { error: "legacy .modal DOM inside migrated dlg" };
    const rect = root.getBoundingClientRect();
    const body = root.querySelector(".dlg-body");
    return {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
      tabs: root.querySelectorAll('[role="tab"]').length,
      selected: root.querySelectorAll('[role="tab"][aria-selected="true"]').length,
      visiblePanels: root.querySelectorAll('[role="tabpanel"]:not([hidden])').length,
    };
  }, selector);
  assert.ok(!report.error, `${label}: ${report.error}`);
  const viewport = page.viewportSize();
  assert.ok(
    report.left >= 0 &&
      report.top >= 0 &&
      report.right <= viewport.width &&
      report.bottom <= viewport.height,
    `${label}: outside viewport (${report.left},${report.top} → ${report.right},${report.bottom})`,
  );
  assert.ok(report.bodyOverflow <= 1, `${label}: body overflows ${report.bodyOverflow}px`);
  assert.equal(report.selected, 1, `${label}: one active tab`);
  assert.equal(report.visiblePanels, 1, `${label}: one visible tabpanel`);
  return report;
}

async function assertWorkspaceWithinViewport(page, label) {
  await settlePage(page);
  const report = await page.evaluate(() => {
    const root = document.querySelector(".tws");
    if (!root) return { error: "missing workspace root" };
    if (document.querySelector(".takeoff-dialog-window, .takeoff-settings-window")) {
      return { error: "legacy takeoff dialog or settings hub shell is still present" };
    }
    if (root.querySelector(".modal")) return { error: "legacy .modal DOM inside workspace" };
    const rect = root.getBoundingClientRect();
    const body = root.querySelector(".tws-body");
    return {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
      tabs: root.querySelectorAll('.tws-tabs [role="tab"]').length,
      selected: root.querySelectorAll('.tws-tabs [role="tab"][aria-selected="true"]').length,
      visiblePanels: root.querySelectorAll("[data-tws-view]:not([hidden])").length,
    };
  });
  assert.ok(!report.error, `${label}: ${report.error}`);
  const viewport = page.viewportSize();
  assert.ok(
    report.left >= 0 &&
      report.top >= 0 &&
      report.right <= viewport.width &&
      report.bottom <= viewport.height,
    `${label}: outside viewport (${report.left},${report.top} → ${report.right},${report.bottom})`,
  );
  assert.ok(
    report.bodyOverflow <= 1,
    `${label}: workspace body overflows ${report.bodyOverflow}px`,
  );
  assert.equal(report.tabs, 4, `${label}: four workspace tabs`);
  assert.equal(report.selected, 1, `${label}: one active workspace tab`);
  assert.equal(report.visiblePanels, 1, `${label}: one visible workspace panel`);
  return report;
}

async function openPreferences(page) {
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.getByRole("menuitem", { name: "Preferences…" }).click();
  const dialog = page.locator(".preferences-window");
  await dialog.waitFor();
  return dialog;
}

async function closeDialog(page, selector) {
  await page.keyboard.press("Escape");
  await page.locator(selector).waitFor({ state: "detached" });
}

try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  for (const theme of themes) {
    for (const scale of scales) {
      const viewport = {
        width: Math.round(1920 / scale),
        height: Math.round(1080 / scale),
      };
      const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 1,
        colorScheme: theme === "light-green" ? "light" : "dark",
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await openDemoProject(page, { base: vite.base });

      const preferences = await openPreferences(page);
      await preferences.getByLabel("Theme").selectOption(theme);
      await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme);
      const prefsReport = await assertDialogWithinViewport(
        page,
        ".preferences-window",
        `${theme} ${scale}x Preferences`,
      );
      assert.equal(prefsReport.tabs, 6);
      await preferences.locator('.d-cat[data-section="data"]').click();
      await preferences.locator('[data-settings-panel="data"]').waitFor({ state: "visible" });
      const data = await page.evaluate(() => {
        const root = document.querySelector(".preferences-window");
        const measure = (node) => {
          const box = node.getBoundingClientRect();
          return { width: Math.round(box.width), height: Math.round(box.height) };
        };
        const switches = [...root.querySelectorAll('button[role="switch"]')];
        const segmented = [...root.querySelectorAll(".segmented-btn")];
        return {
          switches: switches.length,
          segmented: segmented.length,
          switchSizes: switches.map(measure),
          segmentedSizes: segmented.map(measure),
        };
      });
      assert.equal(data.switches, 2, `${theme} ${scale}x Data switches`);
      assert.equal(data.segmented, 3, `${theme} ${scale}x Data segmented buttons`);
      for (const [index, box] of data.switchSizes.entries()) {
        assert.deepEqual(
          box,
          { width: 40, height: 24 },
          `${theme} ${scale}x Data switch ${index + 1} should match the fine-pointer V5 40×24 contract`,
        );
      }
      for (const [index, box] of data.segmentedSizes.entries()) {
        assert.equal(
          box.height,
          24,
          `${theme} ${scale}x Data segmented button ${index + 1} should be 24 px high on a fine pointer`,
        );
      }
      const dataReport = await assertDialogWithinViewport(
        page,
        ".preferences-window",
        `${theme} ${scale}x Preferences Data`,
      );
      assert.equal(dataReport.tabs, 6);
      await closeDialog(page, ".preferences-window");

      await page.keyboard.press("Control+,");
      const projectSettings = page.locator(".project-settings-window");
      await projectSettings.waitFor();
      const settingsReport = await assertDialogWithinViewport(
        page,
        ".project-settings-window",
        `${theme} ${scale}x Project settings`,
      );
      assert.equal(settingsReport.tabs, 5);
      await projectSettings.locator('.d-cat[data-section="measurements"]').click();
      await projectSettings.locator('[data-settings-panel="measurements"]').waitFor({
        state: "visible",
      });
      const checkboxReport = await page.evaluate(() => {
        const accentToken = getComputedStyle(document.documentElement)
          .getPropertyValue("--dialog-accent")
          .trim();
        const rows = [...document.querySelectorAll(".project-settings-window .settings-check-row")];
        return {
          accentToken,
          rows: rows.map((row) => {
            const input = row.querySelector('input[type="checkbox"]');
            if (!input) return null;
            const box = input.getBoundingClientRect();
            return {
              check: row.classList.contains("d-check"),
              width: Math.round(box.width * 10) / 10,
              height: Math.round(box.height * 10) / 10,
              accent: getComputedStyle(input).accentColor,
            };
          }),
        };
      });
      const { accentToken, rows: checkboxes } = checkboxReport;
      const expectedAccent = themeAccents[theme];
      assert.equal(
        accentToken,
        expectedAccent.token,
        `${theme} ${scale}x active --dialog-accent token should be ${expectedAccent.token}`,
      );
      assert.ok(checkboxes.length >= 2, `${theme} ${scale}x measurement check rows`);
      for (const entry of checkboxes) {
        assert.ok(entry?.check, `${theme} ${scale}x check row should carry d-check`);
        assert.ok(entry.width >= 15 && entry.width <= 20, `${entry.width}px checkbox`);
        assert.ok(entry.height >= 15 && entry.height <= 20, `${entry.height}px checkbox`);
        assert.equal(
          entry.accent,
          expectedAccent.computed,
          `${theme} ${scale}x checkbox accent should match active --dialog-accent ${expectedAccent.token} (${expectedAccent.computed})`,
        );
      }
      await closeDialog(page, ".project-settings-window");

      await openTakeoffSettings(page, 0);
      const workspaceReport = await assertWorkspaceWithinViewport(
        page,
        `${theme} ${scale}x Takeoff workspace Definitioner`,
      );
      const workspaceCounts = await page.evaluate(() => ({
        tabs: [...document.querySelectorAll(".tws .tws-tab-count")].map((node) => node.textContent),
        sections: [...document.querySelectorAll(".tws .defs-nav-meta")].map(
          (node) => node.textContent,
        ),
      }));
      assert.equal(workspaceCounts.tabs.length, 2, `${theme} ${scale}x workspace tab counts`);
      for (const value of workspaceCounts.tabs) assert.match(value ?? "", /^\d+$/);
      assert.equal(
        workspaceCounts.sections.length,
        3,
        `${theme} ${scale}x workspace definitions section counts`,
      );
      for (const value of workspaceCounts.sections) {
        assert.match(
          value ?? "",
          /\d/,
          `${theme} ${scale}x definitions count should include a number`,
        );
      }
      const sections = await page.evaluate(() =>
        [...document.querySelectorAll(".tws [data-defs-section]")].map(
          (node) => node.dataset.defsSection,
        ),
      );
      assert.deepEqual(sections, ["objects", "fields", "cards"]);
      for (const [section, selector] of [
        ["fields", ".takeoff-fields"],
        ["cards", ".takeoff-cards"],
        ["objects", ".takeoff-objects"],
      ]) {
        await page.locator(`.tws [data-defs-section="${section}"]`).click();
        await page.locator(`.tws [data-defs-section="${section}"][aria-pressed="true"]`).waitFor();
        await page.locator(`.tws ${selector}`).waitFor({ state: "visible" });
      }
      await page.locator("#tws-tab-schedules").click();
      await page.locator('.tws [data-tws-view="schedules"]').waitFor({ state: "visible" });
      await assertWorkspaceWithinViewport(page, `${theme} ${scale}x workspace Mängdscheman`);
      assert.equal(
        await closeTakeoffWorkspace(page),
        true,
        `${theme} ${scale}x workspace should close through Back`,
      );
      assert.equal(await page.locator(".tws").isVisible(), false);

      await openTakeoffDialog(page);
      const takeoff = await assertWorkspaceWithinViewport(
        page,
        `${theme} ${scale}x workspace dock entry`,
      );
      await page.locator("#tws-tab-order").click();
      await page.locator('.tws [data-tws-view="order"]').waitFor({ state: "visible" });
      await page.locator(".tws #tws-heading-order").waitFor({ state: "visible" });
      await assertWorkspaceWithinViewport(page, `${theme} ${scale}x workspace Beställning`);
      await page.locator("#tws-tab-spaces").click();
      await page.locator('.tws [data-tws-view="spaces"]').waitFor({ state: "visible" });
      await assertWorkspaceWithinViewport(page, `${theme} ${scale}x workspace Utrymmen`);
      await page.locator("#tws-tab-definitions").click();
      await page.locator(".tws .tws-view-definitions").waitFor({ state: "visible" });
      await page.locator('.tws [data-defs-section="objects"]').click();
      await page.locator(".tws .takeoff-objects").waitFor({ state: "visible" });
      await assertWorkspaceWithinViewport(page, `${theme} ${scale}x workspace Definitioner again`);
      assert.equal(
        await closeTakeoffWorkspace(page),
        true,
        `${theme} ${scale}x workspace should close through Back`,
      );
      assert.equal(await page.locator(".tws").isVisible(), false);

      assert.deepEqual(pageErrors, [], `${theme} ${scale}x page errors`);
      console.log(
        `verify-l2: theme=${theme} scale=${Math.round(scale * 100)}% viewport=${viewport.width}x${viewport.height} ` +
          `surfaces=4 prefsTabs=${prefsReport.tabs} projectTabs=${settingsReport.tabs} ` +
          `workspaceTabs=${workspaceReport.tabs} defsSections=${sections.length} ` +
          `takeoffTabs=${takeoff.tabs} dataSwitches=${formatBoxes(data.switchSizes)} ` +
          `dataSegmented=${formatBoxes(data.segmentedSizes)} checkbox=${checkboxes[0].width}x${checkboxes[0].height} ` +
          `accent=${checkboxes[0].accent} tabCounts=${workspaceCounts.tabs.join(",")}`,
      );
      await context.close();
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (vite) await vite.stop();
}
