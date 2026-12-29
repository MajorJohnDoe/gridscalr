import assert from "node:assert/strict";
import { captureLabels } from "./docs-capture-labels.mjs";
import AxeBuilder from "@axe-core/playwright";
import {
  A11Y_FAIL_IMPACTS,
  A11Y_SURFACES,
  A11Y_THEMES,
  a11ySurfaceChecks,
  classifyViolations,
  formatViolation,
  unexpectedIncomplete,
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
  openTakeoffDialog,
  openTakeoffTemplateWizard,
  openTakeoffSettings,
  seedCustomField,
  seedRecentEntries,
  seedSchedules,
  seedEmptyToolChestSet,
  seedSpaces,
  seedToolChest,
  setLanguage,
  settlePage,
  startVite,
} from "./ui-harness.mjs";

/**
 * Automated accessibility gate for the application shell and its dialogs.
 *
 * Every shipped palette runs the shell, the dialogs and the custom-fields
 * inspector section, so a contrast regression in one palette fails the run
 * instead of hiding behind the default (F-116). Serious and critical axe
 * violations fail; moderate, minor and best-practice findings are printed with
 * their targets so they stay visible. There is no allowlist.
 *
 * The freehand canvas has no DOM model to inspect, so it is covered by the
 * manual checklist in `docs/testing.md`, not by this script.
 */
const port = Number(process.env.GRIDSCALR_A11Y_PORT ?? 1436);

const checks = a11ySurfaceChecks();
const results = new Map();

/** The workspace surfaces are inspected through their index so the pass is locale-free. */
const HUB_TABS = [
  { index: 0, id: "takeoff-objects", label: "Takeoff settings Objects tab" },
  { index: 1, id: "takeoff-fields", label: "Takeoff settings Fields tab" },
  { index: 2, id: "takeoff-tables", label: "Takeoff settings Tables tab" },
  { index: 3, id: "takeoff-cards", label: "Takeoff settings Key figures tab" },
];
const swedishChecks = [
  ...HUB_TABS.map((entry) => ({
    key: `sv:${entry.id}`,
    theme: "sv",
    themeLabel: "Swedish",
    surface: entry.id,
    surfaceLabel: entry.label,
  })),
  {
    key: "sv:measurement-flyout",
    theme: "sv",
    themeLabel: "Swedish",
    surface: "measurement-flyout",
    surfaceLabel: "Measurement flyout",
  },
  {
    key: "sv:report-problem",
    theme: "sv",
    themeLabel: "Swedish",
    surface: "report-problem",
    surfaceLabel: "Report a problem dialog",
  },
  {
    key: "sv:quantities",
    theme: "sv",
    themeLabel: "Swedish",
    surface: "quantities",
    surfaceLabel: "Order view",
  },
  {
    key: "sv:spaces",
    theme: "sv",
    themeLabel: "Swedish",
    surface: "spaces",
    surfaceLabel: "Spaces view",
  },
  {
    key: "sv:space-link-flow",
    theme: "sv",
    themeLabel: "Swedish",
    surface: "space-link-flow",
    surfaceLabel: "Space link/unlink panel",
  },
];
let browser;
let vite;

function checkFor(theme, surfaceId) {
  const check = checks.find((entry) => entry.key === `${theme.id}:${surfaceId}`);
  assert.ok(check, `${theme.label} ${surfaceId}: the theme/surface pair is not in the matrix`);
  return check;
}

async function analyze(page, check, selector) {
  await settlePage(page);
  const builder = new AxeBuilder({ page });
  if (selector) builder.include(selector);
  const report = await builder.analyze();
  results.set(check.key, {
    violations: report.violations.length,
    incomplete: report.incomplete.length,
    incompleteRules: [...new Set(report.incomplete.map((entry) => entry.id))],
    incompleteNodes: report.incomplete.flatMap((entry) =>
      entry.nodes.map((node) => ({
        rule: entry.id,
        target: Array.isArray(node.target) ? node.target.join(" ") : String(node.target ?? ""),
      })),
    ),
    ...classifyViolations(report.violations),
  });
}

async function openOrderWorkspaceWithTrace(page) {
  const workspace = await openOrderWorkspace(page);
  const row = workspace.locator("#tws-view-order .quantity-table tbody tr").first();
  await row.waitFor();
  await row.focus();
  await page.keyboard.press("Enter");
  await workspace.locator(".takeoff-trace-region .tws-order-included").waitFor();
  return workspace;
}

async function expectFocusInside(page, selector, check) {
  await settlePage(page);
  const inside = await page.evaluate(
    (dialogSelector) => Boolean(document.activeElement?.closest(dialogSelector)),
    selector,
  );
  assert.equal(
    inside,
    true,
    `${check.themeLabel} ${check.surfaceLabel}: focus should move into the dialog when it opens`,
  );
}

async function assertAndAnalyzeSpaceLinkFlow(page, workspace, spacesRail, check) {
  const label = `${check.themeLabel} ${check.surfaceLabel}`;
  await spacesRail.locator('[data-space-id="space_demo_office"] .space-link-action').click();
  const panel = page.locator(".space-link-flow-panel");
  await panel.waitFor({ state: "visible" });
  await expectFocusInside(page, ".space-link-flow-panel", check);
  assert.equal(
    await panel.locator("#space-link-flow-title").evaluate((node) => node.tagName),
    "H2",
    `${label}: panel title should be an h2`,
  );
  const sectionTags = await panel
    .locator(".space-link-flow-section-title")
    .evaluateAll((nodes) => nodes.map((node) => node.tagName));
  assert.ok(
    sectionTags.length >= 2 && sectionTags.every((tag) => tag === "H3"),
    `${label}: list sections should be h3 headings`,
  );
  if ((await panel.locator(".space-link-flow-group-title").count()) > 0) {
    const groupTags = await panel
      .locator(".space-link-flow-group-title")
      .evaluateAll((nodes) => nodes.map((node) => node.tagName));
    assert.ok(
      groupTags.every((tag) => tag === "H4"),
      `${label}: unavailable groups should be h4 headings`,
    );
  }
  assert.match(
    await panel.locator(".space-link-flow-hint").innerText(),
    /Ctrl\/Cmd/,
    `${label}: desktop hint should name Ctrl/Cmd zoom`,
  );
  assert.equal(
    await panel.locator(".space-link-flow-live").getAttribute("role"),
    "status",
    `${check.themeLabel} ${check.surfaceLabel}: live region must stay persistent`,
  );
  assert.equal(
    await panel.locator(".space-link-flow-live").getAttribute("aria-live"),
    "polite",
    `${check.themeLabel} ${check.surfaceLabel}: live region must be polite`,
  );
  const closeLabel = await panel.locator(".space-link-flow-close").getAttribute("aria-label");
  const cancelLabel = await panel.locator(".space-link-flow-cancel").innerText();
  assert.ok(
    closeLabel && closeLabel !== cancelLabel,
    `${check.themeLabel} ${check.surfaceLabel}: close X needs its own accessible name`,
  );
  const enabled = panel.locator(".space-link-flow-candidate:not(:disabled)");
  if ((await enabled.count()) > 0) {
    const first = enabled.first();
    const id = await first.getAttribute("data-space-link-candidate");
    const candidateName = await first.locator(".space-link-flow-row-title").innerText();
    await first.click();
    const selectedRow = panel.locator(".space-link-flow-selected-row").first();
    assert.equal(
      await selectedRow.locator("button").count(),
      1,
      `${label}: selected row should expose one remove action`,
    );
    const remove = selectedRow.locator(".space-link-flow-remove");
    const removeLabel = await remove.getAttribute("aria-label");
    assert.ok(
      removeLabel && removeLabel.includes(candidateName),
      `${label}: remove control should name the selected measurement`,
    );
    assert.equal(
      await remove.getAttribute("title"),
      removeLabel,
      `${label}: remove tooltip should match its accessible name`,
    );
    await remove.click();
    assert.equal(
      await page.evaluate(() => document.activeElement?.dataset?.spaceLinkCandidate ?? null),
      id,
      `${label}: focus after removing a selected row should return to its candidate toggle`,
    );
    await panel.locator(`[data-space-link-candidate="${id}"]`).click();
  }
  await analyze(page, check, ".space-link-flow-panel");
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached" });
  await workspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
}

/** The old takeoff dialog, settings hub, order and spaces shells are replaced by `.tws`. */
async function assertNoOldTakeoffShells(page, label) {
  assert.equal(
    await page
      .locator(".takeoff-dialog-window, .takeoff-settings-window, .spaces-window, .quantity-dialog")
      .count(),
    0,
    `${label}: an old takeoff, order or spaces shell must not open`,
  );
}

/** Asserts the workspace shows the view/section selected through the helper index. */
async function assertHubSurface(page, index, label) {
  const selectors = [
    ".tws-view-definitions .takeoff-objects",
    ".tws-view-definitions .takeoff-fields",
    ".tws-view-schedules:not([hidden])",
    ".tws-view-definitions .takeoff-cards",
  ];
  const selector = selectors[index];
  assert.equal(
    await page.locator(`.tws ${selector}`).first().isVisible(),
    true,
    `${label}: workspace surface ${selector} should be visible`,
  );
}

async function openPreferences(page) {
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.getByRole("menuitem", { name: "Preferences…" }).click();
  const preferences = page.getByRole("dialog", { name: "Preferences" });
  await preferences.waitFor();
  return preferences;
}

/** The welcome surface must carry its title, steps, recents and footnote. */
async function assertWelcomeContent(page, check) {
  await settlePage(page);
  for (const selector of [
    ".welcome-title",
    ".welcome-subtitle",
    ".welcome-step-list",
    ".recent-name",
    ".recent-meta",
    ".welcome-footnote",
  ]) {
    assert.equal(
      await page.locator(selector).first().isVisible(),
      true,
      `${check.themeLabel} ${check.surfaceLabel}: ${selector} should be visible`,
    );
  }
}

try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  // The welcome screen exists only before a project is open, so its palette
  // pass runs first. Seeded recents put the recent-name and recent-meta rows
  // inside the analysed surface.
  await page.goto(vite.base, { waitUntil: "domcontentloaded" });
  await page.locator(".app-shell").waitFor();
  await seedRecentEntries(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".welcome-card").waitFor();
  for (const theme of A11Y_THEMES) {
    const preferences = await openPreferences(page);
    await preferences.getByLabel("Theme").selectOption(theme.id);
    await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme.id);
    await page.keyboard.press("Escape");
    await preferences.waitFor({ state: "detached" });
    const welcomeCheck = checkFor(theme, "welcome");
    await assertWelcomeContent(page, welcomeCheck);
    await analyze(page, welcomeCheck, ".welcome-card");
  }

  await openDemoProject(page, { base: vite.base });
  await seedCustomField(page);
  await seedSpaces(page);
  await seedSchedules(page);
  await seedToolChest(page);
  await seedEmptyToolChestSet(page);
  await createTwoOpenPages(page);

  for (const theme of A11Y_THEMES) {
    // Preferences is also where the palette is chosen, so it is the first
    // surface and every theme switch goes through it.
    const preferences = await openPreferences(page);
    await preferences.getByLabel("Theme").selectOption(theme.id);
    await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme.id);
    const preferencesCheck = checkFor(theme, "preferences");
    await expectFocusInside(page, ".preferences-window", preferencesCheck);
    await analyze(page, preferencesCheck, ".preferences-window");

    // A danger confirmation the browser fallback can reach: the Preferences
    // Data section's clear-recent action opens a dialog whose confirm button is
    // .btn-danger. Escape cancels it, so the seeded recents stay for the next
    // palette.
    await preferences.getByRole("tab", { name: "Data" }).click();
    await preferences.getByRole("button", { name: "Clear recent files" }).click();
    const dangerConfirm = page.getByRole("dialog", { name: "Clear recent files?" });
    await dangerConfirm.waitFor();
    const dangerCheck = checkFor(theme, "danger-confirm");
    await expectFocusInside(page, ".dialog-layer.is-top .dlg", dangerCheck);
    assert.ok(
      (await page.locator(".dialog-layer.is-top .dlg .is-solid-danger").count()) > 0,
      `${theme.label} ${dangerCheck.surfaceLabel}: a solid danger button should be rendered`,
    );
    await analyze(page, dangerCheck, ".dialog-layer.is-top .dlg");
    await page.keyboard.press("Escape");
    await dangerConfirm.waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
    await preferences.waitFor({ state: "detached" });

    await analyze(page, checkFor(theme, "shell"));

    // The Tool Chest panel with a seeded image tool tile and thumbnail.
    await page.locator("[data-toolchest-btn]").click();
    await page.locator(".toolchest-panel").waitFor();
    await analyze(page, checkFor(theme, "tool-chest"), ".toolchest-panel");
    await page.locator("[data-toolchest-manage]").click();
    const managerDialog = page.locator(".toolchest-manager-dialog");
    await managerDialog.waitFor();
    await settlePage(page);
    const managerCheck = checkFor(theme, "tool-chest-manager");
    await expectFocusInside(page, ".toolchest-manager-dialog", managerCheck);
    await managerDialog.locator('[data-select-set="set_harness_media"]').click();
    await managerDialog.locator(".mgr-tool-card").first().waitFor();
    await analyze(page, managerCheck, ".toolchest-manager-dialog");
    await managerDialog.locator('[data-select-set="set_harness_empty"]').click();
    await managerDialog.locator(".mgr-empty-dropzone").waitFor();
    await analyze(page, checkFor(theme, "tool-chest-manager-empty"), ".toolchest-manager-dialog");
    await managerDialog.locator('.dlg-tab[data-tab="storage"]').click();
    await managerDialog.locator("#mgr-panel-storage .storage-grid").waitFor();
    await analyze(page, checkFor(theme, "tool-chest-manager-storage"), ".toolchest-manager-dialog");
    await managerDialog.locator('.dlg-tab[data-tab="help"]').click();
    await managerDialog.locator("#mgr-panel-help .help-hero").waitFor();
    await analyze(page, checkFor(theme, "tool-chest-manager-help"), ".toolchest-manager-dialog");
    await managerDialog.locator('.dlg-tab[data-tab="library"]').click();
    await managerDialog.locator('[data-select-set="set_harness_media"]').click();
    await managerDialog.locator(".mgr-tool-card").first().waitFor();
    await page.keyboard.press("Escape");
    await managerDialog.waitFor({ state: "detached" });
    if (!(await page.locator(".toolchest-panel").isVisible())) {
      await page.locator("[data-toolchest-btn]").click();
      await page.locator(".toolchest-panel").waitFor();
    }
    const rawResults = await openRawSvgFallbackResultDialog(page);
    const rawResultsCheck = checkFor(theme, "raw-svg-fallback-results");
    await expectFocusInside(page, ".toolchest-svg-results-window", rawResultsCheck);
    assert.equal(
      await rawResults.locator(".toolchest-raw-fallback-btn").isDisabled(),
      true,
      `${theme.label} ${rawResultsCheck.surfaceLabel}: the browser fallback raw action should be disabled`,
    );
    await analyze(page, rawResultsCheck, ".toolchest-svg-results-window");
    await page.keyboard.press("Escape");
    await rawResults.waitFor({ state: "detached" });
    if (!(await page.locator(".toolchest-panel").isVisible())) {
      await page.locator("[data-toolchest-btn]").click();
      await page.locator(".toolchest-panel").waitFor();
    }
    await page.locator('.dock-tab[data-tab="pages"]').click();
    await page.locator(".toolchest-panel").waitFor({ state: "detached" });

    // Selection composition save dialog with a real two-item drawing selection.
    const selectionSave = await openSelectionToolSaveDialog(page, captureLabels("en"));
    const selectionSaveCheck = checkFor(theme, "selection-save-dialog");
    await expectFocusInside(page, ".toolchest-selection-save-dialog", selectionSaveCheck);
    await analyze(page, selectionSaveCheck, ".toolchest-selection-save-dialog");
    await page.keyboard.press("Escape");
    await selectionSave.waitFor({ state: "detached" });
    await page.evaluate(() => window.__gridscalr.store.clearSelection());

    // The measurement flyout is the one settings surface for measurement tools.
    await page.keyboard.press("a");
    await page.getByRole("button", { name: /New measurement options/ }).click();
    const measureFlyout = page.getByRole("dialog", { name: "New measurement options" });
    await measureFlyout.waitFor();
    const measureFlyoutCheck = checkFor(theme, "measurement-flyout");
    await expectFocusInside(page, ".tool-flyout.is-measurement", measureFlyoutCheck);
    await analyze(page, measureFlyoutCheck, ".tool-flyout.is-measurement");
    await page.keyboard.press("Escape");
    await measureFlyout.waitFor({ state: "detached" });
    await page.keyboard.press("v");

    // Project settings, opened with the documented shortcut.
    await page.keyboard.press("Control+,");
    const projectSettings = page.getByRole("dialog", { name: "Project settings" });
    await projectSettings.waitFor();
    const projectSettingsCheck = checkFor(theme, "project-settings");
    await expectFocusInside(page, ".project-settings-window", projectSettingsCheck);
    await analyze(page, projectSettingsCheck, ".project-settings-window");
    await page.keyboard.press("Escape");
    await projectSettings.waitFor({ state: "detached" });

    // Order/Beställning in the unified workspace with row selection and trace.
    const orderWorkspace = await openOrderWorkspaceWithTrace(page);
    const quantitiesCheck = checkFor(theme, "quantities");
    await expectFocusInside(page, ".tws", quantitiesCheck);
    await analyze(page, quantitiesCheck, ".tws");
    await assertNoOldTakeoffShells(page, `${theme.label} order`);
    await closeTakeoffWorkspace(page);
    await orderWorkspace.waitFor({ state: "hidden" });

    // Drawing export.
    await page.getByRole("menuitem", { name: "File" }).click();
    await page.getByRole("menuitem", { name: /^Export/ }).click();
    await page.getByRole("menuitem", { name: "Drawing PDF…" }).click();
    const drawingExport = page.getByRole("dialog");
    await drawingExport.waitFor();
    const drawingExportCheck = checkFor(theme, "drawing-export");
    await expectFocusInside(page, ".drawing-export-window", drawingExportCheck);
    await analyze(page, drawingExportCheck, ".drawing-export-window");
    await page.keyboard.press("Escape");
    await drawingExport.waitFor({ state: "detached" });

    // Help: guide topic and the About pane.
    await page.keyboard.press("F1");
    const help = page.locator(".help-dialog");
    await help.waitFor();
    const helpCheck = checkFor(theme, "help");
    await expectFocusInside(page, ".help-dialog", helpCheck);
    await analyze(page, helpCheck, ".help-dialog");
    await help.locator(".help-tab").last().click();
    const helpAboutCheck = checkFor(theme, "help-about");
    await expectFocusInside(page, ".help-dialog", helpAboutCheck);
    await analyze(page, helpAboutCheck, ".help-dialog");
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "detached" });

    // Recovery center from Preferences → Data.
    const recoveryCenter = await openRecoveryCenterFromPreferences(page);
    const recoveryCheck = checkFor(theme, "recovery-center");
    await expectFocusInside(page, ".recovery-center-dialog", recoveryCheck);
    await analyze(page, recoveryCheck, ".recovery-center-dialog");
    await page.keyboard.press("Escape");
    await recoveryCenter.waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Preferences" }).waitFor({ state: "detached" });

    // Report a problem from Help → Diagnostics.
    const reportDialog = await openReportProblemDialog(page);
    const reportCheck = checkFor(theme, "report-problem");
    await expectFocusInside(page, ".report-problem-dialog", reportCheck);
    await analyze(page, reportCheck, ".report-problem-dialog");
    await page.keyboard.press("Escape");
    await reportDialog.waitFor({ state: "detached" });

    // Project doctor: one pass per top tab.
    const doctor = await openProjectDoctorDialog(page);
    const DOCTOR_TABS = [
      { surface: "project-doctor", label: "Project" },
      { surface: "project-doctor-sources", label: "Sources" },
      { surface: "project-doctor-load", label: "Loading" },
      { surface: "project-doctor-repairs", label: "Repairs" },
    ];
    for (const [index, entry] of DOCTOR_TABS.entries()) {
      if (index > 0) await doctor.locator('.dlg-tab[role="tab"]').nth(index).click();
      const doctorCheck = checkFor(theme, entry.surface);
      await expectFocusInside(page, ".project-doctor-dialog", doctorCheck);
      await analyze(page, doctorCheck, ".project-doctor-dialog");
    }
    await page.keyboard.press("Escape");
    await doctor.waitFor({ state: "detached" });

    // Spaces/Utrymmen in the unified workspace, reached through the View alias.
    const spacesWorkspace = await openSpacesRegister(page);
    const spacesCheck = checkFor(theme, "spaces");
    const spacesRail = spacesWorkspace.locator('[data-tws-mount="spaces-rail"]');
    await spacesRail.locator('.tws-space-tree[role="tree"]').waitFor({ state: "visible" });
    await spacesWorkspace
      .locator('[data-tws-mount="spaces-center"] .spaces-form')
      .waitFor({ state: "visible" });
    const spacesInspector = spacesWorkspace.locator('[data-tws-mount="spaces-inspector"]');
    assert.ok(
      (await spacesInspector.isVisible()) &&
        (await spacesInspector.locator(".tws-spaces-insp-title").innerText()).trim() &&
        (await spacesInspector.locator(".tws-spaces-insp-picker-toggle").isVisible()),
      `${theme.label} spaces: the inspector should name the space and offer the link picker`,
    );
    assert.equal(
      await spacesRail.locator('[role="treeitem"][aria-selected="true"]').count(),
      1,
      `${theme.label} spaces: the tree should expose one selected row`,
    );
    const spacesSearch = spacesRail.locator(".spaces-search");
    await spacesSearch.fill("zzz");
    await settlePage(page);
    assert.equal(
      await spacesRail.locator(".tws-spaces-empty-search").isVisible(),
      true,
      `${theme.label} spaces: a no-match search should explain and clear itself`,
    );
    await spacesRail.locator(".tws-spaces-clear-search").click();
    await expectFocusInside(page, ".tws", spacesCheck);
    await spacesSearch.fill("");
    await expectFocusInside(page, ".tws", spacesCheck);
    await analyze(page, spacesCheck, ".tws");
    await assertNoOldTakeoffShells(page, `${theme.label} spaces`);
    await assertAndAnalyzeSpaceLinkFlow(
      page,
      spacesWorkspace,
      spacesRail,
      checkFor(theme, "space-link-flow"),
    );
    await closeTakeoffWorkspace(page);
    await spacesWorkspace.waitFor({ state: "hidden" });

    // Custom fields editor, reached through View → Takeoff settings →
    // Definitioner · Fields → Manage fields….
    const fields = await openCustomFieldsDialog(page);
    const fieldsCheck = checkFor(theme, "fields");
    await expectFocusInside(page, ".fields-dialog", fieldsCheck);
    await analyze(page, fieldsCheck, ".fields-dialog");
    await page.keyboard.press("Escape");
    await fields.waitFor({ state: "detached" });
    await closeReopenedSettings(page);
    await assertNoOldTakeoffShells(page, `${theme.label} fields`);

    // The same field rendered in Properties for the selected measurement.
    // Escape closes a modal and clears the canvas selection, so the item is
    // selected here rather than before the loop.
    await openMarkupsItem(page, "item_floor_living");
    await analyze(page, checkFor(theme, "fields-inspector"), ".selection-section");
    assert.ok(
      (await page.locator(".selection-section").textContent())?.includes("Fire class"),
      "the selected measurement should show the seeded custom field",
    );

    // The right-dock Takeoff tab, the schedule/table dialogs it opens and
    // the unified takeoff workspace at the end of the theme pass.
    await openSummaryTab(page);
    await analyze(page, checkFor(theme, "summary"), ".schedules-panel");

    // Place-on-drawing dialog, then the placed-table inspector section.
    const placement = await openSchedulePlacementDialog(page);
    const placementCheck = checkFor(theme, "schedule-placement");
    await expectFocusInside(page, ".schedules-placement-window", placementCheck);
    await analyze(page, placementCheck, ".schedules-placement-window");
    await page.keyboard.press("Escape");
    await placement.waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);

    const builder = await openScheduleBuilder(page);
    const builderCheck = checkFor(theme, "schedule-builder");
    await expectFocusInside(page, ".schedules-builder-window", builderCheck);
    await analyze(page, builderCheck, ".schedules-builder-window");
    await page.keyboard.press("Escape");
    await builder.waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);

    const csv = await openScheduleCsvImport(page);
    const csvCheck = checkFor(theme, "schedule-csv");
    await expectFocusInside(page, ".schedules-csv-modal", csvCheck);
    await analyze(page, csvCheck, ".schedules-csv-modal");
    await page.keyboard.press("Escape");
    await csv.waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);

    const wizard = await openTakeoffTemplateWizard(page);
    const wizardCheck = checkFor(theme, "takeoff-wizard");
    await expectFocusInside(page, ".takeoff-template-wizard-modal", wizardCheck);
    await analyze(page, wizardCheck, ".takeoff-template-wizard-modal");
    await wizard.locator('[data-template-id="factory_doors_floor"]').click();
    await wizard.getByRole("button", { name: "Continue" }).click();
    const wizardCustomCheck = checkFor(theme, "takeoff-wizard-custom");
    await expectFocusInside(page, ".takeoff-template-wizard-modal", wizardCustomCheck);
    await analyze(page, wizardCustomCheck, ".takeoff-template-wizard-modal");
    await page.keyboard.press("Escape");
    await wizard.waitFor({ state: "detached" });
    await closeTakeoffWorkspace(page);

    // The unified takeoff workspace, Mängdscheman over the demo project.
    const workspace = await openTakeoffDialog(page);
    await workspace
      .locator(".tws-sched-rail .tws-sched-item")
      .first()
      .waitFor({ state: "visible" });
    const workspaceCheck = checkFor(theme, "takeoff-dialog");
    await expectFocusInside(page, ".tws", workspaceCheck);
    await analyze(page, workspaceCheck, ".tws");
    await assertNoOldTakeoffShells(page, `${theme.label} takeoff workspace`);
    await closeTakeoffWorkspace(page);

    await openPlacedTableInspector(page);
    await analyze(page, checkFor(theme, "schedule-inspector"), ".selection-section");

    // Definitioner Objects/Fields/Key figures plus Mängdscheman (the legacy
    // Tables mapping), one surface at a time through the dock overflow alias.
    for (const entry of HUB_TABS) {
      await openTakeoffSettings(page, entry.index);
      const check = checkFor(theme, entry.id);
      await assertHubSurface(page, entry.index, `${theme.label} ${entry.label}`);
      await expectFocusInside(page, ".tws", check);
      await analyze(page, check, ".tws");
      await assertNoOldTakeoffShells(page, `${theme.label} ${entry.label}`);
      await closeTakeoffWorkspace(page);
    }
    // The workspace is opened from the Takeoff tab; return the inspector to
    // Properties so the next theme starts from the same state.
    await openPlacedTableInspector(page);
  }

  // The same four tabs in Swedish, so a localized label that clips or breaks a
  // name cannot pass on the English pass alone.
  await setLanguage(page, "sv");
  for (const check of swedishChecks) {
    if (check.surface === "measurement-flyout") {
      await page.keyboard.press("a");
      await page.locator(".context-measure-options").click();
      await page.locator(".tool-flyout.is-measurement").waitFor();
      await expectFocusInside(page, ".tool-flyout.is-measurement", check);
      await analyze(page, check, ".tool-flyout.is-measurement");
      await page.keyboard.press("Escape");
      await page.locator(".tool-flyout.is-measurement").waitFor({ state: "detached" });
      await page.keyboard.press("v");
      continue;
    }
    if (check.surface === "report-problem") {
      const report = await openReportProblemDialog(page, captureLabels("sv"));
      await expectFocusInside(page, ".report-problem-dialog", check);
      await analyze(page, check, ".report-problem-dialog");
      await page.keyboard.press("Escape");
      await report.waitFor({ state: "detached" });
      continue;
    }
    if (check.surface === "quantities") {
      const workspace = await openOrderWorkspaceWithTrace(page);
      await expectFocusInside(page, ".tws", check);
      await analyze(page, check, ".tws");
      await assertNoOldTakeoffShells(page, `Swedish ${check.surfaceLabel}`);
      await closeTakeoffWorkspace(page);
      await workspace.waitFor({ state: "hidden" });
      continue;
    }
    if (check.surface === "spaces") {
      const workspace = await openSpacesRegister(page, captureLabels("sv"));
      await workspace.locator(".tws-space-tree").waitFor({ state: "visible" });
      await workspace.locator(".spaces-form").waitFor({ state: "visible" });
      await expectFocusInside(page, ".tws", check);
      await analyze(page, check, ".tws");
      await assertNoOldTakeoffShells(page, `Swedish ${check.surfaceLabel}`);
      await closeTakeoffWorkspace(page);
      await workspace.waitFor({ state: "hidden" });
      continue;
    }
    if (check.surface === "space-link-flow") {
      const workspace = await openSpacesRegister(page, captureLabels("sv"));
      const rail = workspace.locator('[data-tws-mount="spaces-rail"]');
      await rail.locator(".tws-space-tree").waitFor({ state: "visible" });
      await assertAndAnalyzeSpaceLinkFlow(page, workspace, rail, check);
      await closeTakeoffWorkspace(page);
      await workspace.waitFor({ state: "hidden" });
      continue;
    }
    const entry = HUB_TABS.find((tab) => tab.id === check.surface);
    await openTakeoffSettings(page, entry.index);
    await assertHubSurface(page, entry.index, `Swedish ${entry.label}`);
    await expectFocusInside(page, ".tws", check);
    await analyze(page, check, ".tws");
    await assertNoOldTakeoffShells(page, `Swedish ${entry.label}`);
    await closeTakeoffWorkspace(page);
  }
  await setLanguage(page, "en");

  assert.deepEqual(pageErrors, [], "the accessibility run should not raise page errors");
  assert.equal(
    results.size,
    checks.length + swedishChecks.length,
    `${checks.length + swedishChecks.length} palette/surface checks were expected, ${results.size} ran`,
  );

  let failing = 0;
  let reported = 0;
  let incompleteFailures = 0;
  for (const check of [...checks, ...swedishChecks]) {
    const result = results.get(check.key);
    assert.ok(result, `${check.themeLabel} ${check.surfaceLabel}: the surface was not checked`);
    failing += result.failing.length;
    reported += result.reported.length;
    const unexpected = unexpectedIncomplete(result.incompleteRules);
    incompleteFailures += unexpected.length;
    console.log(
      `${check.themeLabel} · ${check.surfaceLabel}: ${result.violations} violation(s), ` +
        `${result.failing.length} serious/critical, ${result.reported.length} reported, ` +
        `${result.incomplete} rule(s) needing manual review across ` +
        `${result.incompleteNodes.length} node(s)` +
        (result.incompleteRules.length ? ` (${result.incompleteRules.join(", ")}).` : "."),
    );
    if (unexpected.length) {
      console.error(
        `  FAIL ${check.themeLabel} ${check.surfaceLabel}: unexpected incomplete ` +
          `${unexpected.join(", ")}; only color-contrast (gradient backgrounds) is reviewed.`,
      );
      for (const node of result.incompleteNodes.filter((entry) =>
        unexpected.includes(entry.rule),
      )) {
        console.error(`    ${node.rule} ${node.target}`);
      }
    }
    for (const violation of [...result.failing, ...result.reported]) {
      const level =
        violation.impact === "serious" || violation.impact === "critical" ? "FAIL" : "note";
      for (const line of formatViolation(violation)) console.log(`  ${level} ${line}`);
    }
  }

  const matrix = `${A11Y_THEMES.length} palettes × ${A11Y_SURFACES.length} surfaces plus ${swedishChecks.length} Swedish checks`;
  if (failing > 0 || incompleteFailures > 0) {
    console.error(
      `Accessibility gate failed: ${failing} serious/critical violation(s) and ` +
        `${incompleteFailures} unexpected incomplete rule(s) across ${matrix}.`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Accessibility gate passed: ${matrix} (${checks.length + swedishChecks.length} checks), no ` +
        `${A11Y_FAIL_IMPACTS.join("/")} violations (${reported} lower-impact finding(s) reported).`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (vite) await vite.stop();
}
