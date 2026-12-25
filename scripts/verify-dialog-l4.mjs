import assert from "node:assert/strict";
import {
  launchBrowser,
  openDemoProject,
  openProjectDoctorDialog,
  openRecoveryCenterFromPreferences,
  openReportProblemDialog,
  startVite,
} from "./ui-harness.mjs";
import {
  cycleTabs,
  directDialog,
  dismiss,
  inspectDialog,
  openDirect,
} from "./verify-dialog-l4-support.mjs";

/**
 * L4 verify pass (#649): exercises Help, recovery, report-a-problem, project
 * doctor, the 5.4 recovery prompt, the 5.9 raw-SVG fallback confirmation and
 * the direct prompt/form/conflict surfaces in real Steel dark and Light Green
 * at 100/150/200 % viewports. Every surface is the production V5 `.dlg`
 * DOM/CSS from the Vite module graph.
 */
const port = Number(process.env.GRIDSCALR_VERIFY_L4_PORT ?? 1443);
const themes = ["steel", "light-green"];
const scales = [1, 1.5, 2];
let browser;
let vite;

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
  assert.equal(
    await doctor.locator(".doctor-panel .doctor-head-row").count(),
    4,
    `${prefix} Project doctor head rows`,
  );
  await cycleTabs(doctor, 4, `${prefix} Project doctor`);
  await dismiss(page, ".project-doctor-dialog", `${prefix} Project doctor`);

  reports.calibration = await directDialog(
    page,
    ".dlg.a-form",
    `${prefix} Calibration`,
    "/src/ui/dialogs.ts",
    "calibrationDialog",
    [{ defaultUnit: "mm", hasMeasurements: true, pageCount: 4, currentPage: 1 }],
  );
  await dismiss(page, ".dlg.a-form", `${prefix} Calibration`);

  reports.confirm = await directDialog(
    page,
    ".dlg.a-prompt",
    `${prefix} Confirm`,
    "/src/features/dialogHost/index.ts",
    "confirmDialog",
    ["Delete layer", "Delete Walls?", "Delete", { danger: true, subtitle: "“Walls” · Layer" }],
  );
  await dismiss(page, ".dlg.a-prompt", `${prefix} Confirm`);

  reports.unsaved = await directDialog(
    page,
    ".dlg.a-prompt",
    `${prefix} Unsaved`,
    "/src/features/dialogHost/index.ts",
    "unsavedChangesDialog",
    ["Plan has unsaved changes.", "“Plan”"],
  );
  await dismiss(page, ".dlg.a-prompt", `${prefix} Unsaved`);

  reports.recoveryPrompt = await directDialog(
    page,
    ".dlg.a-prompt",
    `${prefix} Recovery prompt`,
    "/src/ui/dialogs.ts",
    "recoveryDialog",
    ["Plan", "2026-10-01T10:00:00.000Z"],
  );
  assert.match(reports.recoveryPrompt.subtitle ?? "", /Local autosave/);
  await dismiss(page, ".dlg.a-prompt", `${prefix} Recovery prompt`);

  await openDirect(page, () => {
    void import("/src/features/rawSvgRaster/index.ts").then(({ defaultRawSvgRasterClient }) => {
      const previous = defaultRawSvgRasterClient.available;
      defaultRawSvgRasterClient.available = () => true;
      void import("/src/features/toolChest/ui/rawSvgFallbackDialog.ts").then(
        ({ openRawSvgFallbackDialog }) => {
          const pending = openRawSvgFallbackDialog({
            home: "project",
            setId: "set_project",
            candidate: {
              name: "Complex.svg",
              bytes: new TextEncoder().encode("<svg><text>raw</text></svg>"),
            },
          });
          defaultRawSvgRasterClient.available = previous;
          window.__verifyL4Pending = pending;
        },
      );
    });
  });
  reports.rawSvg = await inspectDialog(
    page,
    ".raw-svg-fallback-dialog",
    `${prefix} Raw SVG fallback`,
  );
  assert.match(reports.rawSvg.subtitle ?? "", /Complex\.svg/);
  await dismiss(page, ".raw-svg-fallback-dialog", `${prefix} Raw SVG fallback`);

  const version = (name) => ({
    name,
    pages: 2,
    items: 3,
    sizeBytes: 2048,
    updatedAt: "2026-10-01T10:00:00.000Z",
    sha256: "a".repeat(64),
    modifiedAt: 1_700_000_000_000,
  });
  reports.conflict = await directDialog(
    page,
    ".conflict-dialog",
    `${prefix} Conflict`,
    "/src/features/saveIntegrity/ui.ts",
    "conflictDialog",
    [
      {
        targetPath: "/work/Plan.gridscalr",
        current: { sha256: "b".repeat(64), sizeBytes: 1900, modifiedAt: 1_700_000_100_000 },
        local: version("Plan"),
        disk: version("Plan on disk"),
      },
    ],
  );
  assert.match(reports.conflict.subtitle ?? "", /Plan\.gridscalr/);
  await dismiss(page, ".conflict-dialog", `${prefix} Conflict`);

  reports.compare = await directDialog(
    page,
    ".compare-dialog",
    `${prefix} Compare`,
    "/src/features/saveIntegrity/index.ts",
    "compareDialog",
    [
      {
        local: version("Plan"),
        disk: null,
        diff: null,
        diskError: true,
        targetPath: "/work/Plan.gridscalr",
      },
    ],
  );
  assert.match(reports.compare.subtitle ?? "", /Plan\.gridscalr/);
  await dismiss(page, ".compare-dialog", `${prefix} Compare`);

  reports.backups = await directDialog(
    page,
    ".backup-manager-dialog",
    `${prefix} Backup manager`,
    "/src/features/saveIntegrity/index.ts",
    "openBackupManager",
    [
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
    ],
  );
  assert.match(reports.backups.subtitle ?? "", /Plan\.gridscalr/);
  await dismiss(page, ".backup-manager-dialog", `${prefix} Backup manager`);

  reports.message = await directDialog(
    page,
    ".dlg.a-prompt",
    `${prefix} Message`,
    "/src/features/dialogHost/index.ts",
    "messageDialog",
    ["Warning", "The drawing could not be opened.\n\nCheck /work/Plan.pdf", "warning"],
  );
  await dismiss(page, ".dlg.a-prompt", `${prefix} Message`);

  reports.restoreLinks = await directDialog(
    page,
    ".restore-links-dialog",
    `${prefix} Restore links`,
    "/src/features/saveIntegrity/index.ts",
    "showRestoreLinkReport",
    [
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
      2,
    ],
  );
  assert.match(reports.restoreLinks.subtitle ?? "", /1 of 2/);
  await dismiss(page, ".restore-links-dialog", `${prefix} Restore links`);

  reports.recoveryEmpty = await directDialog(
    page,
    ".recovery-center-dialog",
    `${prefix} Recovery empty`,
    "/src/features/sessionRecovery/index.ts",
    "showRecoveryCenter",
    [[]],
  );
  await dismiss(page, ".recovery-center-dialog", `${prefix} Recovery empty`);

  reports.conflictedCopies = await directDialog(
    page,
    ".conflicted-copies-dialog",
    `${prefix} Conflicted copies`,
    "/src/features/conflictedCopies/index.ts",
    "showConflictedCopies",
    [
      [
        {
          path: "/work/Plan (conflicted copy 2026-11-11 1010).gridscalr",
          fileName: "Plan (conflicted copy 2026-11-11 1010).gridscalr",
          sizeBytes: 2048,
          modifiedAt: 1_700_000_000_000,
        },
      ],
      { projectFileName: "Plan.gridscalr" },
    ],
  );
  await dismiss(page, ".conflicted-copies-dialog", `${prefix} Conflicted copies`);

  for (const key of Object.keys(reports)) {
    if (key === "message") continue;
    assert.ok(reports[key].subtitle, `${prefix} ${key}: V5 header subtitle missing`);
  }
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
