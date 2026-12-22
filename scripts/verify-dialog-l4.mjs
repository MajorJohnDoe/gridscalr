import assert from "node:assert/strict";
import {
  launchBrowser,
  openDemoProject,
  openProjectDoctorDialog,
  openRecoveryCenterFromPreferences,
  openReportProblemDialog,
  settlePage,
  startVite,
} from "./ui-harness.mjs";

/**
 * L4 verify pass (#649): exercises Help, recovery, report-a-problem, project
 * doctor and the direct L4 prompt/form/conflict surfaces in real Steel dark
 * and Light Green at 100/150/200 % viewports. Every surface is the production
 * V5 `.dlg` DOM/CSS from the Vite module graph.
 */
const port = Number(process.env.GRIDSCALR_VERIFY_L4_PORT ?? 1443);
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
    const accent = rootStyle.getPropertyValue("--dialog-accent").trim();
    return {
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
        ".modal, .modal-header, .modal-body, .modal-footer, .btn, .input, .select, .field, .field-label, .check-row, .form-stack, .form-error",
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
      primaryText: primaryStyle?.color ?? null,
      rootBg: rootStyle.backgroundColor,
      accent,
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
    assert.notEqual(
      report.primaryBg,
      report.accent,
      `${label}: primary must not be a solid accent fill`,
    );
    assert.notEqual(report.primaryText, report.accent, `${label}: primary text must stay readable`);
  }
  if (report.tabs) {
    assert.equal(report.selected, 1, `${label}: one active tab`);
    assert.equal(report.visiblePanels, 1, `${label}: one visible tabpanel`);
  }
  return report;
}

async function dismiss(page, selector, label) {
  await page.keyboard.press("Escape");
  await page.locator(selector).waitFor({ state: "detached" });
  const result = await page.evaluate(() => window.__verifyL4Pending ?? null);
  await page.evaluate(() => {
    window.__verifyL4Pending = null;
  });
  return { label, result };
}

async function openDirect(page, body) {
  await page.evaluate(body);
  await page.waitForFunction(() => Boolean(document.querySelector(".dialog-layer.is-top .dlg")));
}

async function cycleTabs(root, count, label) {
  const tabs = root.locator(
    '.dlg-tab[role="tab"], .help-tab[role="tab"], .recovery-tab[role="tab"]',
  );
  assert.equal(await tabs.count(), count, `${label}: tab count`);
  for (let index = 0; index < count; index += 1) {
    await tabs.nth(index).click();
    await settlePage(root.page());
    assert.equal(
      await root.locator('[role="tabpanel"]:not([hidden])').count(),
      1,
      `${label}: one visible panel after tab ${index + 1}`,
    );
  }
}

async function runThemeScale(page, theme, scale) {
  const reports = {};
  const prefix = `${theme} ${scale}x`;

  await page.keyboard.press("F1");
  const help = page.locator(".help-dialog");
  await help.waitFor();
  reports.help = await inspectDialog(page, ".help-dialog", `${prefix} Help`);
  await cycleTabs(help, 5, `${prefix} Help`);
  await help.locator('.help-tab[role="tab"]').first().click();

  const search = help.locator(".help-search");
  await search.fill("a");
  assert.ok((await help.locator(".help-search-result").count()) <= 12, `${prefix} Help search cap`);
  await search.fill("");
  await dismiss(page, ".help-dialog", `${prefix} Help`);

  const center = await openRecoveryCenterFromPreferences(page);
  reports.recoveryCenter = await inspectDialog(
    page,
    ".recovery-center-dialog",
    `${prefix} Recovery center`,
  );
  await cycleTabs(center, 2, `${prefix} Recovery center`);
  await dismiss(page, ".recovery-center-dialog", `${prefix} Recovery center`);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Preferences" }).waitFor({ state: "detached" });

  const report = await openReportProblemDialog(page);
  reports.reportProblem = await inspectDialog(
    page,
    ".report-problem-dialog",
    `${prefix} Report a problem`,
  );
  assert.ok((await report.locator(".d-codeblock").count()) === 1, `${prefix} report diagnostics`);
  assert.ok(
    (await report.locator(".diagnostics-attach input").isChecked()) === true,
    `${prefix} report attach default`,
  );
  await dismiss(page, ".report-problem-dialog", `${prefix} Report a problem`);

  const doctor = await openProjectDoctorDialog(page);
  reports.doctor = await inspectDialog(page, ".project-doctor-dialog", `${prefix} Project doctor`);
  await cycleTabs(doctor, 4, `${prefix} Project doctor`);
  await dismiss(page, ".project-doctor-dialog", `${prefix} Project doctor`);

  await openDirect(page, () => {
    void import("/src/ui/dialogs.ts").then(({ calibrationDialog }) => {
      window.__verifyL4Pending = calibrationDialog({
        defaultUnit: "mm",
        hasMeasurements: true,
        pageCount: 4,
        currentPage: 1,
      });
    });
  });
  reports.calibration = await inspectDialog(page, ".dlg.a-form", `${prefix} Calibration`);
  await dismiss(page, ".dlg.a-form", `${prefix} Calibration`);

  await openDirect(page, () => {
    void import("/src/features/dialogHost/index.ts").then(({ confirmDialog }) => {
      window.__verifyL4Pending = confirmDialog("Delete layer", "Delete Walls?", "Delete", {
        danger: true,
      });
    });
  });
  reports.confirm = await inspectDialog(page, ".dlg.a-prompt", `${prefix} Confirm`);
  await dismiss(page, ".dlg.a-prompt", `${prefix} Confirm`);

  await openDirect(page, () => {
    void import("/src/features/dialogHost/index.ts").then(({ unsavedChangesDialog }) => {
      window.__verifyL4Pending = unsavedChangesDialog("Plan has unsaved changes.");
    });
  });
  reports.unsaved = await inspectDialog(page, ".dlg.a-prompt", `${prefix} Unsaved`);
  await dismiss(page, ".dlg.a-prompt", `${prefix} Unsaved`);

  await openDirect(page, () => {
    void import("/src/features/saveIntegrity/ui.ts").then(({ conflictDialog }) => {
      const summary = (name) => ({
        name,
        pages: 2,
        items: 3,
        sizeBytes: 2048,
        updatedAt: "2026-10-01T10:00:00.000Z",
        sha256: "a".repeat(64),
        modifiedAt: 1_700_000_000_000,
      });
      window.__verifyL4Pending = conflictDialog({
        targetPath: "/work/Plan.gridscalr",
        current: { sha256: "b".repeat(64), sizeBytes: 1900, modifiedAt: 1_700_000_100_000 },
        local: summary("Plan"),
        disk: summary("Plan on disk"),
      });
    });
  });
  reports.conflict = await inspectDialog(page, ".conflict-dialog", `${prefix} Conflict`);
  await dismiss(page, ".conflict-dialog", `${prefix} Conflict`);

  await openDirect(page, () => {
    void import("/src/features/saveIntegrity/index.ts").then(({ compareDialog }) => {
      const summary = (name) => ({
        name,
        pages: 2,
        items: 3,
        sizeBytes: 2048,
        updatedAt: "2026-10-01T10:00:00.000Z",
        sha256: "a".repeat(64),
        modifiedAt: 1_700_000_000_000,
      });
      window.__verifyL4Pending = compareDialog({
        local: summary("Plan"),
        disk: null,
        diff: null,
        diskError: true,
      });
    });
  });
  reports.compare = await inspectDialog(page, ".compare-dialog", `${prefix} Compare`);
  await dismiss(page, ".compare-dialog", `${prefix} Compare`);

  await openDirect(page, () => {
    void import("/src/features/saveIntegrity/index.ts").then(({ openBackupManager }) => {
      window.__verifyL4Pending = openBackupManager(
        [
          {
            path: "/app-data/backups/prj/backup-1.gridscalr",
            fileName: "backup-1.gridscalr",
            sizeBytes: 120,
            modifiedAt: 1_700_000_000_000,
            projectPath: "/work/Plan.gridscalr",
          },
        ],
        { currentProjectPath: "/work/Plan.gridscalr", retention: 3 },
      );
    });
  });
  reports.backups = await inspectDialog(page, ".backup-manager-dialog", `${prefix} Backup manager`);
  await dismiss(page, ".backup-manager-dialog", `${prefix} Backup manager`);

  await openDirect(page, () => {
    void import("/src/features/dialogHost/index.ts").then(({ messageDialog }) => {
      window.__verifyL4Pending = messageDialog(
        "Warning",
        "The drawing could not be opened.\n\nCheck /work/Plan.pdf",
        "warning",
      );
    });
  });
  reports.message = await inspectDialog(page, ".dlg.a-prompt", `${prefix} Message`);
  await dismiss(page, ".dlg.a-prompt", `${prefix} Message`);

  await openDirect(page, () => {
    void import("/src/features/saveIntegrity/index.ts").then(({ showRestoreLinkReport }) => {
      window.__verifyL4Pending = showRestoreLinkReport(
        [
          {
            documentId: "doc1",
            name: "Old.pdf",
            candidates: ["/old/Plan.pdf"],
            resolvedPath: null,
            matched: null,
            reason: "staleAbsolute",
          },
        ],
        "/work/Plan.gridscalr",
      );
    });
  });
  reports.restoreLinks = await inspectDialog(
    page,
    ".restore-links-dialog",
    `${prefix} Restore links`,
  );
  await dismiss(page, ".restore-links-dialog", `${prefix} Restore links`);

  await openDirect(page, () => {
    void import("/src/features/sessionRecovery/index.ts").then(({ showRecoveryCenter }) => {
      window.__verifyL4Pending = showRecoveryCenter([]);
    });
  });
  reports.recoveryEmpty = await inspectDialog(
    page,
    ".recovery-center-dialog",
    `${prefix} Recovery empty`,
  );
  await dismiss(page, ".recovery-center-dialog", `${prefix} Recovery empty`);

  await openDirect(page, () => {
    void import("/src/features/conflictedCopies/index.ts").then(({ showConflictedCopies }) => {
      window.__verifyL4Pending = showConflictedCopies(
        [
          {
            path: "/work/Plan (conflicted copy 2026-11-11 1010).gridscalr",
            fileName: "Plan (conflicted copy 2026-11-11 1010).gridscalr",
            sizeBytes: 2048,
            modifiedAt: 1_700_000_000_000,
          },
        ],
        { projectFileName: "Plan.gridscalr" },
      );
    });
  });
  reports.conflictedCopies = await inspectDialog(
    page,
    ".conflicted-copies-dialog",
    `${prefix} Conflicted copies`,
  );
  await dismiss(page, ".conflicted-copies-dialog", `${prefix} Conflicted copies`);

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
      const summary = Object.entries(reports)
        .map(([key, value]) => `${key}:${value.width}px/t${value.tabs}`)
        .join(",");
      console.log(
        `verify-l4: theme=${theme} scale=${Math.round(scale * 100)}% ` +
          `viewport=${viewport.width}x${viewport.height} surfaces=${Object.keys(reports).length} ` +
          `${summary} ` +
          `primary=${reports.conflict.primaryBg}/${reports.conflict.primaryBorder}` +
          `/text:${reports.conflict.primaryText} ` +
          `root=${reports.doctor.rootBg} focus=${reports.doctor.focusInside}`,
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
