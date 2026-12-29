import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import {
  launchBrowser,
  openDemoProject,
  repoRoot,
  settlePage,
  startVite,
  waitForApp,
  waitForToastsGone,
} from "./ui-harness.mjs";
import { waitForCanvasInk } from "./page-excerpt-verify-canvas.mjs";

/** Browser verification for Skapa från markering (#765), using the real dialogs. */
const port = Number(process.env.GRIDSCALR_PAGE_EXCERPT_PORT ?? 1452);
const artifactDir = resolve(repoRoot, "artifacts", "page-excerpt-765");
const fixturePdf = resolve(repoRoot, "fixtures", "industrial-plan.pdf");
const fixtureTif = resolve(repoRoot, "fixtures", "tiff", "rgb8-deflate.tif");
let vite;
let browser;

async function sha256(path) {
  return createHash("sha256")
    .update(await readFile(path))
    .digest("hex");
}

async function waitForExcerptReady(page) {
  const dialog = page.locator(".page-excerpt-window");
  await dialog.waitFor();
  await page.locator(".excerpt-stage.is-ready").waitFor({ timeout: 20_000 });
  await page.locator('.dlg-foot button[data-action="create"]:not([disabled])').waitFor();
  return dialog;
}

async function openSourceChoice(page, { mode, title }) {
  if (mode === "new") {
    await page.getByRole("menuitem", { name: "File" }).click();
    await page.getByRole("menuitem", { name: "New project…" }).click();
  } else {
    await page.evaluate(() => {
      void window.__gridscalr.app.addPageFlow();
    });
  }
  const source = page.getByRole("dialog", { name: title });
  await source.waitFor();
  await source.getByText("Create from selection", { exact: true }).click();
  return source;
}

async function frameAspect(dialog) {
  const box = await dialog.locator(".excerpt-frame").boundingBox();
  assert.ok(box, "crop frame has no bounding box");
  return box.width / box.height;
}

async function assertPartialCrop(dialog, label) {
  const frame = await dialog.locator(".excerpt-frame").boundingBox();
  const source = await dialog.locator(".excerpt-source-canvas").boundingBox();
  assert.ok(frame && source, `${label}: crop frame and source canvas must exist`);
  assert.ok(
    frame.width < source.width * 0.75 || frame.height < source.height * 0.75,
    `${label}: crop must be a genuine partial area, got frame ${frame.width}x${frame.height} in ${source.width}x${source.height}`,
  );
}

async function assertRenderedExcerpt(page, label) {
  const stats = await waitForCanvasInk(page);
  await settlePage(page);
  assert.equal(stats.loadingVisible, false, `${label}: loading indicator must be hidden`);
  assert.ok(
    stats.ink > 400,
    `${label}: expected non-background pixels in crop area, got ${stats.ink}`,
  );
  assert.ok(
    stats.coverage > 0.003,
    `${label}: rendered crop coverage too small (${stats.coverage})`,
  );
  assert.ok(
    Math.max(stats.spanX, stats.spanY) > 0.2,
    `${label}: rendered content does not span the expected crop region (${stats.spanX}/${stats.spanY})`,
  );
  return stats;
}

async function verifyNewProjectExcerpt(page, sourceHash) {
  await page.goto(vite.base, { waitUntil: "domcontentloaded" });
  await waitForApp(page);
  const source = await openSourceChoice(page, { mode: "new", title: "New project" });
  assert.equal(
    await source.locator(".export-note").textContent(),
    "Choose a PDF/TIF drawing first. You frame the area in the next step.",
  );
  const chooserPromise = page.waitForEvent("filechooser");
  await source.getByRole("button", { name: "Choose file…" }).click();
  await (await chooserPromise).setFiles(fixturePdf);

  const dialog = await waitForExcerptReady(page);
  assert.equal(await dialog.locator(".excerpt-page-select option").count(), 3);
  assert.equal(
    await dialog.locator(".d-seg").nth(1).locator("button.is-active").textContent(),
    "Landscape",
    "source page orientation should default to landscape",
  );
  assert.equal(
    await dialog.locator(".excerpt-scale").textContent(),
    "Not to scale until you calibrate the new page",
  );
  await dialog.locator(".d-seg").nth(0).getByRole("button", { name: "A3" }).click();
  await dialog.locator(".d-seg").nth(1).getByRole("button", { name: "Portrait" }).click();
  assert.ok(Math.abs((await frameAspect(dialog)) - 297 / 420) < 0.02);
  await assertPartialCrop(dialog, "new project A3 portrait");

  const leftBefore = await dialog.locator(".excerpt-frame").evaluate((node) => node.style.left);
  await dialog.locator(".excerpt-frame").focus();
  await page.keyboard.press("ArrowLeft");
  const leftAfter = await dialog.locator(".excerpt-frame").evaluate((node) => node.style.left);
  assert.notEqual(leftAfter, leftBefore, "arrow key should move the crop frame");

  const cropShot = resolve(artifactDir, "page-excerpt-new-project-crop.png");
  await settlePage(page);
  await page.screenshot({ path: cropShot });
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.waitForFunction(
    () => window.__gridscalr.store.project?.documents[0]?.name === "industrial-plan – A3.pdf",
    null,
    { timeout: 20_000 },
  );
  const pageStats = await assertRenderedExcerpt(page, "new project A3 portrait");
  const state = await page.evaluate(() => {
    const project = window.__gridscalr.store.project;
    const doc = project.documents[0];
    return {
      pages: project.pages.length,
      docs: project.documents.length,
      doc: doc && { name: doc.name, kind: doc.kind, storage: doc.storage, path: doc.path },
      calibration: project.pages[0].state.calibration ?? null,
    };
  });
  assert.equal(state.pages, 1);
  assert.equal(state.docs, 1);
  assert.equal(state.doc?.kind, "pdf");
  assert.equal(state.doc?.storage, "reference");
  assert.equal(state.calibration, null);

  await page.keyboard.press("Control+Shift+f");
  const search = page.locator(".search-panel");
  await search.waitFor();
  await search.getByLabel("Search drawing text").fill("WAREHOUSE");
  await search.locator(".search-result").first().waitFor({ timeout: 20_000 });
  const resultCount = await search.locator(".search-result").count();
  assert.ok(resultCount > 0, "derived excerpt should keep extractable PDF text");
  await search.getByRole("button", { name: "Close search" }).click();
  await waitForToastsGone(page);
  const projectShot = resolve(artifactDir, "page-excerpt-new-project-page.png");
  await settlePage(page);
  await page.screenshot({ path: projectShot });
  assert.equal(await sha256(fixturePdf), sourceHash, "source PDF bytes must stay unchanged");
  return { cropShot, projectShot, resultCount, pageStats };
}

async function verifyAddPageExcerpt(page, sourceHash) {
  await openDemoProject(page, { base: vite.base });
  const before = await page.evaluate(() => ({
    pages: window.__gridscalr.store.project.pages.length,
    docs: window.__gridscalr.store.project.documents.length,
    currentId: window.__gridscalr.store.project.pages[window.__gridscalr.store.ui.page - 1]?.id,
    source: window.__gridscalr.store.project.pages.map((record) => ({
      id: record.id,
      calibrated: Boolean(record.state.calibration),
      ppm: record.state.calibration?.pointsPerMeter ?? null,
    })),
  }));
  assert.ok(before.pages >= 3, "demo project should have pages");
  const calibrated = before.source.find((entry) => entry.calibrated);
  const uncalibrated = before.source.find((entry) => !entry.calibrated);

  const sourceDialog = await openSourceChoice(page, { mode: "add", title: "Add page" });
  assert.equal(
    await sourceDialog.locator(".export-note").textContent(),
    "Frame an area of a page to add it as a new page.",
  );
  await sourceDialog.getByRole("button", { name: "Choose area…" }).click();
  const dialog = await waitForExcerptReady(page);
  const select = dialog.locator(".excerpt-page-select");
  assert.equal(await select.inputValue(), before.currentId, "add page defaults to current page");

  if (uncalibrated) {
    await select.selectOption(uncalibrated.id);
    await page.waitForFunction(
      () =>
        document.querySelector(".excerpt-scale")?.textContent ===
        "Not to scale until you calibrate the new page",
      null,
      { timeout: 20_000 },
    );
    assert.equal(
      await dialog
        .locator(".excerpt-scale")
        .evaluate((node) => node.classList.contains("is-warning")),
      true,
    );
  }
  if (calibrated) {
    await select.selectOption(calibrated.id);
    await page.waitForFunction(
      () =>
        document
          .querySelector(".excerpt-scale")
          ?.textContent?.startsWith("Scale follows the source:"),
      null,
      { timeout: 20_000 },
    );
    const note = await dialog.locator(".excerpt-scale").textContent();
    assert.match(note, /^Scale follows the source: 1:\d+/);
  }
  await dialog.locator(".d-seg").nth(0).getByRole("button", { name: "A2" }).click();
  assert.ok(Math.abs((await frameAspect(dialog)) - 594 / 420) < 0.02);
  await dialog.locator(".d-seg").nth(1).getByRole("button", { name: "Portrait" }).click();
  assert.ok(Math.abs((await frameAspect(dialog)) - 420 / 594) < 0.02);
  await assertPartialCrop(dialog, "add page A2 portrait");

  const dialogShot = resolve(artifactDir, "page-excerpt-add-dialog.png");
  await settlePage(page);
  await page.screenshot({ path: dialogShot });
  await dialog.getByRole("button", { name: "Create page" }).click();
  await page.waitForFunction(
    (count) => window.__gridscalr.store.project.pages.length === count,
    before.pages + 1,
    { timeout: 20_000 },
  );
  await page.waitForFunction(() => window.__gridscalr.canvas.pageSize() !== undefined, null, {
    timeout: 20_000,
  });
  const pageStats = await assertRenderedExcerpt(page, "added A2 portrait page");
  const after = await page.evaluate(() => {
    const project = window.__gridscalr.store.project;
    return {
      pages: project.pages.length,
      docs: project.documents.length,
      currentPage: window.__gridscalr.store.ui.page,
      newDoc: project.documents.at(-1),
      newPage: project.pages.at(-1),
      sourceCalibrations: project.pages
        .slice(0, -1)
        .map((record) => record.state.calibration?.pointsPerMeter ?? null),
    };
  });
  assert.equal(after.docs, before.docs + 1);
  assert.equal(after.currentPage, before.pages + 1);
  assert.equal(after.newDoc.name, "industrial-plan – A2.pdf");
  assert.equal(after.newDoc.storage, "reference");
  assert.equal(after.newPage.documentId, after.newDoc.id);
  if (calibrated) {
    assert.equal(after.newPage.state.calibration?.source, "manual");
    assert.ok(after.newPage.state.calibration.ratio > 0);
  }
  assert.deepEqual(
    after.sourceCalibrations,
    before.source.map((entry) => entry.ppm),
    "source page calibrations must stay unchanged",
  );
  await waitForToastsGone(page);
  const addedShot = resolve(artifactDir, "page-excerpt-added-page.png");
  await settlePage(page);
  await page.screenshot({ path: addedShot });
  assert.equal(await sha256(fixturePdf), sourceHash, "source PDF bytes must stay unchanged");
  return { dialogShot, addedShot, sourcePages: before.pages, pageStats };
}

async function verifyTiffExcerpt(page, sourceHash) {
  await page.goto(vite.base, { waitUntil: "domcontentloaded" });
  await waitForApp(page);
  const source = await openSourceChoice(page, { mode: "new", title: "New project" });
  const chooserPromise = page.waitForEvent("filechooser");
  await source.getByRole("button", { name: "Choose file…" }).click();
  await (await chooserPromise).setFiles(fixtureTif);
  const dialog = await waitForExcerptReady(page);
  assert.equal(await dialog.locator(".excerpt-page-select").count(), 0);
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.waitForFunction(
    () => window.__gridscalr.store.project?.documents[0]?.name === "rgb8-deflate – A4.pdf",
    null,
    { timeout: 20_000 },
  );
  const pageStats = await assertRenderedExcerpt(page, "TIF new project A4");
  assert.equal(await sha256(fixtureTif), sourceHash, "source TIF bytes must stay unchanged");
  const sourceDoc = await page.evaluate(() => {
    const doc = window.__gridscalr.store.project.documents[0];
    return { name: doc.name, kind: doc.kind, path: doc.path, storage: doc.storage };
  });
  assert.equal(sourceDoc.name, "rgb8-deflate – A4.pdf");
  assert.equal(sourceDoc.kind, "pdf");
  assert.equal(sourceDoc.path, null);
  return pageStats;
}

async function verifyCoarseTargets() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await openDemoProject(page, { base: vite.base });
    assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
    const sourceDialog = await openSourceChoice(page, { mode: "add", title: "Add page" });
    await sourceDialog.getByRole("button", { name: "Choose area…" }).click();
    const dialog = await waitForExcerptReady(page);
    await settlePage(page);
    assert.equal(await dialog.locator(".excerpt-handle").count(), 4);
    const targets = dialog.locator(
      ".excerpt-handle, .d-seg button, .excerpt-page-select, .excerpt-zoom-group .d-btn, .dlg-foot button, .dlg-close",
    );
    for (let index = 0; index < (await targets.count()); index += 1) {
      const box = await targets.nth(index).boundingBox();
      assert.ok(
        box && box.width >= 44 && box.height >= 44,
        `coarse target ${index} is ${box?.width}x${box?.height}`,
      );
    }
    assert.equal(
      await dialog.locator(".d-seg").nth(1).locator("button.is-active").textContent(),
      "Landscape",
    );
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await dialog.waitFor({ state: "detached" });
  } finally {
    await context.close();
  }
}

try {
  await mkdir(artifactDir, { recursive: true });
  const pdfHashBefore = await sha256(fixturePdf);
  const tifHashBefore = await sha256(fixtureTif);
  vite = await startVite({ port });
  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const created = await verifyNewProjectExcerpt(page, pdfHashBefore);
  const added = await verifyAddPageExcerpt(page, pdfHashBefore);
  const tiff = await verifyTiffExcerpt(page, tifHashBefore);
  await verifyCoarseTargets();
  assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join("; ")}`);

  const artifactPaths = [
    "page-excerpt-new-project-crop.png",
    "page-excerpt-new-project-page.png",
    "page-excerpt-add-dialog.png",
    "page-excerpt-added-page.png",
  ];
  const artifacts = {};
  for (const name of artifactPaths) {
    artifacts[name] = await sha256(resolve(artifactDir, name));
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        searchResults: created.resultCount,
        addPageSourcePages: added.sourcePages,
        newProjectInk: created.pageStats,
        addedPageInk: added.pageStats,
        tiffPageInk: tiff,
        artifactDir,
        artifacts,
        sourcesUnchanged: {
          pdf: (await sha256(fixturePdf)) === pdfHashBefore,
          tif: (await sha256(fixtureTif)) === tifHashBefore,
        },
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await vite?.stop();
}
