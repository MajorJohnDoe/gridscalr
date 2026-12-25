import assert from "node:assert/strict";
import {
  closeReopenedSettings,
  closeTakeoffWorkspace,
  launchBrowser,
  openCustomFieldsDialog,
  openDemoProject,
  openScheduleBuilder,
  openScheduleCsvImport,
  openSchedulePlacementDialog,
  openSelectionToolSaveDialog,
  openSpacesRegister,
  openTakeoffTemplateWizard,
  settlePage,
  startVite,
} from "./ui-harness.mjs";

/**
 * L3 verify pass (#649): exercises form/editor and file-flow dialogs in real
 * Steel dark and Light Green at 100/150/200 % viewports. Everything is the
 * production dialog DOM/CSS; file flows that need native pickers are opened
 * directly from the same Vite module graph.
 */
const port = Number(process.env.GRIDSCALR_VERIFY_L3_PORT ?? 1442);
const themes = ["steel", "light-green"];
const scales = [1, 1.5, 2];
let browser;
let vite;

async function inspectDialog(page, selector, label) {
  await settlePage(page);
  const report = await page.evaluate((rootSelector) => {
    const root = document.querySelector(rootSelector);
    if (!root) return { error: "missing root" };
    const rect = root.getBoundingClientRect();
    const body = root.querySelector(".dlg-body");
    const primary = root.querySelector(".dlg-foot .d-btn.is-primary");
    const primaryStyle = primary ? getComputedStyle(primary) : null;
    const rootStyle = getComputedStyle(root);
    return {
      primaryText: primaryStyle?.color ?? null,
      classes: root.className,
      role: root.getAttribute("role"),
      ariaModal: root.getAttribute("aria-modal"),
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      width: Math.round(rect.width),
      bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
      legacy: root.querySelectorAll(
        ".modal, .modal-header, .modal-body, .modal-footer, .btn, .input, .select, .field, .field-label, .check-row, .form-stack",
      ).length,
      hasHeader: Boolean(root.querySelector(".dlg-head .dlg-titles h2")),
      hasClose: Boolean(root.querySelector(".dlg-close")),
      hasFoot: Boolean(root.querySelector(".dlg-foot")),
      badFooter: root.querySelectorAll(".dlg-foot button:not(.d-btn)").length,
      tabs: root.querySelectorAll('[role="tab"]').length,
      selected: root.querySelectorAll('[role="tab"][aria-selected="true"]').length,
      visiblePanels: root.querySelectorAll('[role="tabpanel"]:not([hidden])').length,
      focusInside: Boolean(document.activeElement && root.contains(document.activeElement)),
      primaryBg: primaryStyle?.backgroundColor ?? null,
      primaryBorder: primaryStyle?.borderColor ?? null,
      rootBg: rootStyle.backgroundColor,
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
  assert.ok(report.classes.split(/\s+/).includes("dlg"), `${label}: not a V5 .dlg`);
  assert.equal(report.role, "dialog", `${label}: role`);
  assert.equal(report.ariaModal, "false", `${label}: non-modal`);
  assert.equal(report.legacy, 0, `${label}: legacy dialog/control classes remained`);
  assert.equal(report.hasHeader, true, `${label}: compact header missing`);
  assert.equal(report.hasClose, true, `${label}: close button missing`);
  assert.equal(report.hasFoot, true, `${label}: footer missing`);
  assert.equal(report.badFooter, 0, `${label}: footer button is not a V5 d-btn`);
  assert.ok(report.bodyOverflow <= 1, `${label}: body overflows ${report.bodyOverflow}px`);
  assert.equal(report.focusInside, true, `${label}: focus should move into the dialog`);
  if (report.primaryBg) {
    assert.notEqual(report.primaryBg, "rgba(0, 0, 0, 0)", `${label}: primary background missing`);
    assert.notEqual(
      report.primaryBg,
      report.primaryBorder,
      `${label}: primary should be accent-tinted with an accent border`,
    );
  }
  if (report.tabs) {
    assert.equal(report.selected, 1, `${label}: one active tab`);
    assert.equal(report.visiblePanels, 1, `${label}: one visible tabpanel`);
  }
  return report;
}

async function inspectWorkspace(page, viewSelector, label) {
  await settlePage(page);
  const report = await page.evaluate((selector) => {
    const root = document.querySelector(".tws");
    const view = document.querySelector(selector);
    if (!root || !view) return { error: "missing workspace root or view" };
    if (document.querySelector(".modal, .spaces-window, .quantity-dialog")) {
      return { error: "legacy dialog shell is still present" };
    }
    const rect = root.getBoundingClientRect();
    const viewRect = view.getBoundingClientRect();
    const body = root.querySelector(".tws-body");
    return {
      width: Math.round(rect.width),
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      viewLeft: Math.round(viewRect.left),
      viewTop: Math.round(viewRect.top),
      viewRight: Math.round(viewRect.right),
      viewBottom: Math.round(viewRect.bottom),
      bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
      viewOverflow: view.scrollWidth - view.clientWidth,
      viewVisible: !view.hidden && view.getClientRects().length > 0,
      focusInside: Boolean(document.activeElement && root.contains(document.activeElement)),
    };
  }, viewSelector);
  assert.ok(!report.error, `${label}: ${report.error}`);
  const viewport = page.viewportSize();
  for (const box of [
    report,
    {
      ...report,
      left: report.viewLeft,
      top: report.viewTop,
      right: report.viewRight,
      bottom: report.viewBottom,
    },
  ]) {
    assert.ok(
      box.left >= 0 && box.top >= 0 && box.right <= viewport.width && box.bottom <= viewport.height,
      `${label}: outside viewport (${box.left},${box.top} → ${box.right},${box.bottom})`,
    );
  }
  assert.equal(report.viewVisible, true, `${label}: workspace view should be visible`);
  assert.ok(
    report.bodyOverflow <= 1,
    `${label}: workspace body overflows ${report.bodyOverflow}px`,
  );
  assert.ok(
    report.viewOverflow <= 1,
    `${label}: workspace view overflows ${report.viewOverflow}px`,
  );
  assert.equal(report.focusInside, true, `${label}: focus should move into the workspace`);
  return report;
}

async function dismiss(page, selector, label) {
  await page.keyboard.press("Escape");
  await page.locator(selector).waitFor({ state: "detached" });
  const result = await page.evaluate(() => window.__verifyL3Pending ?? null);
  await page.evaluate(() => {
    window.__verifyL3Pending = null;
  });
  return { label, result };
}

async function openDirect(page, body) {
  await page.evaluate(body);
  await page.waitForFunction(() => Boolean(document.querySelector(".dialog-layer.is-top .dlg")));
}

async function runThemeScale(page, theme, scale) {
  const reports = {};
  const { closeReopenedSettings: closeHub } = { closeReopenedSettings };

  await openScheduleBuilder(page);
  reports.builder = await inspectDialog(
    page,
    ".schedules-builder-window",
    `${theme} ${scale}x builder`,
  );
  await dismiss(page, ".schedules-builder-window", `${theme} ${scale}x builder`);
  await closeTakeoffWorkspace(page);

  await openSchedulePlacementDialog(page);
  reports.placement = await inspectDialog(
    page,
    ".schedules-placement-window",
    `${theme} ${scale}x placement`,
  );
  await dismiss(page, ".schedules-placement-window", `${theme} ${scale}x placement`);
  await closeTakeoffWorkspace(page);

  const fields = await openCustomFieldsDialog(page);
  reports.fields = await inspectDialog(page, ".fields-dialog", `${theme} ${scale}x fields`);
  assert.equal(reports.fields.tabs, 2, `${theme} ${scale}x fields tabs`);
  await fields.locator('.dlg-tab[role="tab"]').nth(1).click();
  await settlePage(page);
  assert.equal(await fields.locator('[role="tabpanel"]:not([hidden])').count(), 1);
  await page.keyboard.press("Escape");
  await fields.waitFor({ state: "detached" });
  await closeHub(page);

  await openSpacesRegister(page);
  reports.spaces = await inspectWorkspace(page, "#tws-view-spaces", `${theme} ${scale}x spaces`);
  assert.equal(
    await closeTakeoffWorkspace(page),
    true,
    `${theme} ${scale}x spaces: Back should close the workspace`,
  );
  await page.locator(".tws").waitFor({ state: "hidden" });

  await openTakeoffTemplateWizard(page);
  reports.wizard = await inspectDialog(
    page,
    ".takeoff-template-wizard-modal",
    `${theme} ${scale}x wizard`,
  );
  await dismiss(page, ".takeoff-template-wizard-modal", `${theme} ${scale}x wizard`);
  await closeTakeoffWorkspace(page);

  await openScheduleCsvImport(page);
  reports.csv = await inspectDialog(page, ".schedules-csv-modal", `${theme} ${scale}x csv`);
  await dismiss(page, ".schedules-csv-modal", `${theme} ${scale}x csv`);
  await closeTakeoffWorkspace(page);

  await openSelectionToolSaveDialog(page);
  reports.selection = await inspectDialog(
    page,
    ".toolchest-selection-save-dialog",
    `${theme} ${scale}x selection save`,
  );
  const homeCards = await page
    .locator(".toolchest-selection-save-dialog .toolchest-home-row .d-choice")
    .count();
  assert.ok(homeCards >= 2, `${theme} ${scale}x selection save: home choice cards`);
  await dismiss(page, ".toolchest-selection-save-dialog", `${theme} ${scale}x selection save`);
  await page.evaluate(() => window.__gridscalr.store.clearSelection());

  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: /^Export/ }).click();
  await page.getByRole("menuitem", { name: "Drawing PDF…" }).click();
  reports.drawing = await inspectDialog(
    page,
    ".drawing-export-window",
    `${theme} ${scale}x drawing export`,
  );
  assert.equal(
    await page.locator(".drawing-export-window .d-export-area .d-choice").count(),
    2,
    `${theme} ${scale}x drawing export area choices`,
  );
  assert.equal(
    await page.locator(".drawing-export-window .d-export-pages .d-seg").count(),
    1,
    `${theme} ${scale}x drawing export page segments`,
  );
  assert.ok(
    (await page.locator(".drawing-export-window .d-export-layer-card .d-layer-row").count()) >= 1,
    `${theme} ${scale}x drawing export layer rows`,
  );
  assert.equal(
    await page
      .locator(
        ".drawing-export-window .export-form, .drawing-export-window .export-layout, " +
          ".drawing-export-window .export-summary, .drawing-export-window .export-layer-row, " +
          ".drawing-export-window .export-section, .drawing-export-window .export-radio",
      )
      .count(),
    0,
    `${theme} ${scale}x drawing export legacy classes`,
  );
  await dismiss(page, ".drawing-export-window", `${theme} ${scale}x drawing export`);

  await page.evaluate(() => window.__gridscalr.app.openPackageDialogForDocs());
  reports.packageOptions = await inspectDialog(
    page,
    ".package-options-window",
    `${theme} ${scale}x package options`,
  );
  assert.equal(
    await page.locator(".package-options-window .package-contents-card.d-card").count(),
    1,
    `${theme} ${scale}x package contents card`,
  );
  assert.equal(
    await page.locator(".package-options-window .package-contents-card .d-check").count(),
    3,
    `${theme} ${scale}x package contents checks`,
  );
  assert.equal(
    await page.locator(".package-options-window .d-notice.is-danger").count(),
    1,
    `${theme} ${scale}x package desktop-only notice`,
  );
  await dismiss(page, ".package-options-window", `${theme} ${scale}x package options`);

  await page.evaluate(() => {
    void window.__gridscalr.app.addPageFlow();
  });
  reports.sheetSource = await inspectDialog(
    page,
    ".sheet-source-window",
    `${theme} ${scale}x sheet source`,
  );
  await dismiss(page, ".sheet-source-window", `${theme} ${scale}x sheet source`);

  await openDirect(page, () => {
    void import("/src/ui/pageImportDialog.ts").then(({ pageImportDialog }) => {
      window.__verifyL3Pending = pageImportDialog({
        fileName: "Plan.pdf",
        pageCount: 3,
        mode: "add",
        destinationPages: 2,
        requestThumbnail: async () => null,
      });
    });
  });
  reports.pageImport = await inspectDialog(
    page,
    ".page-import-window",
    `${theme} ${scale}x page import`,
  );
  await dismiss(page, ".page-import-window", `${theme} ${scale}x page import`);

  await openDirect(page, () => {
    void import("/src/features/projectImport/ui.ts").then(({ projectImportDialog }) => {
      window.__verifyL3Pending = projectImportDialog({
        sourceName: "Source",
        fileName: "Source.gridscalr",
        destinationPage: 4,
        groups: [
          {
            documentId: "doc_pdf",
            documentName: "Plan.pdf",
            documentKind: "pdf",
            pageCount: 2,
            canLocate: true,
            pages: [
              { page: 1, name: "Ground floor", itemCount: 4, available: true },
              { page: 2, name: "Upper floor", itemCount: 2, available: false },
            ],
          },
        ],
        requestThumbnail: async () => null,
        locateDocument: async () => false,
      });
    });
  });
  reports.projectImport = await inspectDialog(
    page,
    ".project-import-window",
    `${theme} ${scale}x project import`,
  );
  await dismiss(page, ".project-import-window", `${theme} ${scale}x project import`);

  await openDirect(page, () => {
    void import("/src/features/projectImport/preflightUi.ts").then(
      ({ projectImportPreflightDialog }) => {
        window.__verifyL3Pending = projectImportPreflightDialog({
          preflight: {
            sourceName: "Source",
            documents: 1,
            pages: 2,
            items: 5,
            categories: 1,
            countTypes: 0,
            lineTypes: 1,
            assets: 0,
            missingDocuments: [],
            skippedPages: [],
            checksumDocuments: [],
            pageCountChanges: [],
            warnings: [],
            unresolved: { spaces: 0, schedules: 0, customValues: 0 },
          },
          sources: [
            {
              documentId: "doc_pdf",
              name: "Plan.pdf",
              kind: "pdf",
              selectedPages: 2,
              importablePages: 2,
              expectedPageCount: 2,
              actualPageCount: 2,
              missing: false,
              checksumChanged: false,
              pageCountChanged: false,
            },
          ],
        });
      },
    );
  });
  reports.preflight = await inspectDialog(
    page,
    ".project-import-preflight-window",
    `${theme} ${scale}x preflight`,
  );
  const footerSummary = await page
    .locator(".project-import-preflight-window .dlg-foot .preflight-summary")
    .textContent();
  assert.ok(footerSummary?.includes("2"), `${theme} ${scale}x preflight footer summary`);
  assert.equal(
    await page.locator(".project-import-preflight-window .preflight-sources-table.d-table").count(),
    1,
    `${theme} ${scale}x preflight source table`,
  );
  assert.equal(
    await page.locator(".project-import-preflight-window tr.preflight-document").count(),
    1,
    `${theme} ${scale}x preflight source row`,
  );
  assert.equal(
    await page
      .locator(".project-import-preflight-window .preflight-counts-card .preflight-count-pill")
      .count(),
    7,
    `${theme} ${scale}x preflight counts pills`,
  );
  assert.equal(
    await page
      .locator(".project-import-preflight-window .preflight-sources-pill .d-pill.is-success")
      .count(),
    1,
    `${theme} ${scale}x preflight verified pill`,
  );
  assert.equal(
    await page.locator(".project-import-preflight-window .preflight-attention").isHidden(),
    true,
    `${theme} ${scale}x preflight attention hidden when ready`,
  );
  await dismiss(page, ".project-import-preflight-window", `${theme} ${scale}x preflight`);

  await openDirect(page, () => {
    void import("/src/features/pageModel/ui.ts").then(({ sourceReplacementDialog }) => {
      window.__verifyL3Pending = sourceReplacementDialog({
        documentName: "Plan.pdf",
        newFileName: "Plan B.pdf",
        newPageCount: 2,
        rows: [
          {
            pageId: "page_1",
            page: 1,
            localPage: 1,
            name: "Ground",
            calibrated: true,
            scaleLocked: false,
          },
          {
            pageId: "page_2",
            page: 2,
            localPage: 2,
            name: "Upper",
            calibrated: false,
            scaleLocked: true,
          },
        ],
        defaultMappings: [{ pageId: "page_1", newLocalPage: 1 }],
        requestThumbnail: async () => null,
      });
    });
  });
  reports.replacement = await inspectDialog(
    page,
    ".replace-source-window",
    `${theme} ${scale}x source replacement`,
  );
  await dismiss(page, ".replace-source-window", `${theme} ${scale}x source replacement`);

  await openDirect(page, () => {
    void import("/src/features/schematics").then(({ openLineTypeDialog }) => {
      window.__verifyL3Pending = openLineTypeDialog();
    });
  });
  reports.lineTypes = await inspectDialog(
    page,
    ".line-type-dialog-window",
    `${theme} ${scale}x line types`,
  );
  assert.ok(
    (await page.locator(".line-type-dialog-window .line-type-row").count()) >= 1,
    `${theme} ${scale}x line types rows`,
  );
  assert.equal(
    await page.locator('.line-type-dialog-window .line-type-select[aria-pressed="true"]').count(),
    1,
    `${theme} ${scale}x line types selected row`,
  );
  assert.equal(
    await page.locator(".line-type-dialog-window .line-type-editor .line-type-name").count(),
    1,
    `${theme} ${scale}x line types editor`,
  );
  await dismiss(page, ".line-type-dialog-window", `${theme} ${scale}x line types`);

  await openDirect(page, () => {
    void import("/src/features/schematics").then(({ openRailDialog }) => {
      const store = window.__gridscalr.store;
      const rail = store.project.layers
        .flatMap((layer) => layer.items)
        .find((item) => item.kind === "rail");
      if (!rail) throw new Error("demo project has no rail item");
      window.__verifyL3Pending = openRailDialog(rail.id);
    });
  });
  reports.rail = await inspectDialog(page, ".rail-dialog-window", `${theme} ${scale}x I/O rail`);
  assert.ok(
    (await page.locator(".rail-dialog-window .rail-row").count()) >= 1,
    `${theme} ${scale}x I/O rail rows`,
  );
  assert.equal(
    await page.locator(".rail-dialog-window .rail-options input").count(),
    2,
    `${theme} ${scale}x I/O rail options`,
  );
  await dismiss(page, ".rail-dialog-window", `${theme} ${scale}x I/O rail`);

  await page.evaluate(() => window.__gridscalr.store.clearSelection());
  return reports;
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
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await openDemoProject(page, { base: vite.base });
      await page.getByRole("menuitem", { name: "Settings" }).click();
      await page.getByRole("menuitem", { name: /Preferences/ }).click();
      const preferences = page.locator(".preferences-window");
      await preferences.waitFor();
      await preferences.getByLabel("Theme").selectOption(theme);
      await page.waitForFunction((id) => document.documentElement.dataset.theme === id, theme);
      await page.keyboard.press("Escape");
      await preferences.waitFor({ state: "detached" });
      const reports = await runThemeScale(page, theme, scale);
      assert.deepEqual(errors, [], `${theme} ${scale}x page errors`);
      console.log(
        `verify-l3: theme=${theme} scale=${Math.round(scale * 100)}% ` +
          `viewport=${viewport.width}x${viewport.height} ` +
          `surfaces=${Object.keys(reports).length} ` +
          `widths=${Object.entries(reports)
            .map(([key, value]) => `${key}:${value.width}`)
            .join(",")} ` +
          `primary=${reports.drawing.primaryBg}/${reports.drawing.primaryBorder}` +
          `/text:${reports.drawing.primaryText} ` +
          `root=${reports.builder.rootBg} tabs=${reports.fields.tabs}`,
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
