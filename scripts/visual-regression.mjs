import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  closeTakeoffWorkspace,
  launchBrowser,
  openDemoProject,
  openMarkupsItem,
  repoRoot,
  openSelectionToolSaveDialog,
  seedToolChest,
  settlePage,
  startVite,
  waitForToastsGone,
} from "./ui-harness.mjs";

const port = Number(process.env.GRIDSCALR_VISUAL_PORT ?? 1420);
const tolerance = {
  maxDiffPixels: Number(process.env.GRIDSCALR_VISUAL_MAX_PIXELS ?? 300),
  maxChannelDelta: Number(process.env.GRIDSCALR_VISUAL_MAX_DELTA ?? 12),
};
const baselineDir = resolve(repoRoot, "tests", "visual");
const fontDir = resolve(repoRoot, "node_modules", "pdfjs-dist", "standard_fonts");
const update = process.argv.includes("--update");
const failureDir = resolve(repoRoot, "visual-regression-failures");

let browser;
let vite;
let failed = false;

async function installVisualFonts(page) {
  const [regular, bold, italic, boldItalic] = await Promise.all([
    readFile(resolve(fontDir, "LiberationSans-Regular.ttf")),
    readFile(resolve(fontDir, "LiberationSans-Bold.ttf")),
    readFile(resolve(fontDir, "LiberationSans-Italic.ttf")),
    readFile(resolve(fontDir, "LiberationSans-BoldItalic.ttf")),
  ]);
  const face = (data, weight, style) =>
    `@font-face { font-family: "Inter"; src: url(data:font/ttf;base64,${data.toString("base64")}) format("truetype"); font-weight: ${weight}; font-style: ${style}; }`;
  await page.addStyleTag({
    content: [
      face(regular, 400, "normal"),
      face(bold, 700, "normal"),
      face(italic, 400, "italic"),
      face(boldItalic, 700, "italic"),
    ].join("\n"),
  });
  await page.addStyleTag({
    content:
      "* { scrollbar-width: none !important; } *::-webkit-scrollbar { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
}

async function compareScreenshot(page, file, actual) {
  if (update) {
    await mkdir(baselineDir, { recursive: true });
    await writeFile(resolve(baselineDir, file), actual);
    console.log(`${file}: baseline updated`);
    return;
  }
  const baseline = await readFile(resolve(baselineDir, file));
  const result = await page.evaluate(
    async ({ actualBase64, baselineBase64 }) => {
      const load = (src) =>
        new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error("Could not decode a PNG screenshot."));
          image.src = `data:image/png;base64,${src}`;
        });
      const [actualImage, baselineImage] = await Promise.all([
        load(actualBase64),
        load(baselineBase64),
      ]);
      if (
        actualImage.width !== baselineImage.width ||
        actualImage.height !== baselineImage.height
      ) {
        return {
          sizeMismatch: true,
          width: actualImage.width,
          height: actualImage.height,
          baselineWidth: baselineImage.width,
          baselineHeight: baselineImage.height,
        };
      }
      const canvas = document.createElement("canvas");
      canvas.width = actualImage.width;
      canvas.height = actualImage.height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Could not create a comparison canvas.");
      context.drawImage(actualImage, 0, 0);
      const actualPixels = context.getImageData(0, 0, canvas.width, canvas.height);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(baselineImage, 0, 0);
      const baselinePixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const diff = context.createImageData(canvas.width, canvas.height);
      let diffPixels = 0;
      let maxChannelDelta = 0;
      for (let index = 0; index < actualPixels.data.length; index += 4) {
        let pixelDelta = 0;
        for (let channel = 0; channel < 3; channel += 1) {
          const delta = Math.abs(
            actualPixels.data[index + channel] - baselinePixels.data[index + channel],
          );
          pixelDelta = Math.max(pixelDelta, delta);
        }
        if (pixelDelta > 0) {
          diffPixels += 1;
          maxChannelDelta = Math.max(maxChannelDelta, pixelDelta);
          diff.data[index] = 255;
          diff.data[index + 1] = 0;
          diff.data[index + 2] = 0;
          diff.data[index + 3] = 255;
        } else {
          const shade = Math.round(baselinePixels.data[index] * 0.35 + 190);
          diff.data[index] = shade;
          diff.data[index + 1] = shade;
          diff.data[index + 2] = shade;
          diff.data[index + 3] = 255;
        }
      }
      context.putImageData(diff, 0, 0);
      return {
        width: canvas.width,
        height: canvas.height,
        diffPixels,
        maxChannelDelta,
        diffDataUrl: canvas.toDataURL("image/png"),
      };
    },
    { actualBase64: actual.toString("base64"), baselineBase64: baseline.toString("base64") },
  );

  if (result.sizeMismatch) {
    failed = true;
    console.error(
      `${file}: size ${result.width}×${result.height}, baseline ${result.baselineWidth}×${result.baselineHeight}`,
    );
    await saveFailure(file, actual);
    return;
  }
  if (
    result.diffPixels > tolerance.maxDiffPixels ||
    result.maxChannelDelta > tolerance.maxChannelDelta
  ) {
    failed = true;
    console.error(
      `${file}: ${result.diffPixels} pixels differ, max channel delta ${result.maxChannelDelta} ` +
        `(allowed ${tolerance.maxDiffPixels} / ${tolerance.maxChannelDelta})`,
    );
    await saveFailure(file, actual, result.diffDataUrl);
    return;
  }
  console.log(
    `${file}: ${result.diffPixels} differing pixels, max channel delta ${result.maxChannelDelta}`,
  );
}

async function saveFailure(file, actual, diffDataUrl) {
  await mkdir(failureDir, { recursive: true });
  await writeFile(resolve(failureDir, file.replace(/\.png$/, "-actual.png")), actual);
  if (diffDataUrl) {
    const base64 = diffDataUrl.replace(/^data:image\/png;base64,/, "");
    await writeFile(
      resolve(failureDir, file.replace(/\.png$/, "-diff.png")),
      Buffer.from(base64, "base64"),
    );
  }
}

try {
  await rm(failureDir, { recursive: true, force: true });
  vite = await startVite({ port });
  browser = await launchBrowser({
    args: [
      "--font-render-hinting=none",
      "--disable-font-subpixel-positioning",
      "--disable-lcd-text",
      "--force-color-profile=srgb",
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  page.on("pageerror", (error) => console.warn(`Page error: ${error.message}`));

  const capture = async (file) => {
    await page.mouse.move(2, 2);
    await settlePage(page);
    await page.waitForTimeout(60);
    // Canvas and thumbnail rasterisation differs by platform and is covered by
    // the pointer-level canvas regressions and the manual visual checklist.
    const actual = await page.screenshot({
      mask: [page.locator("canvas"), page.locator(".page-thumb")],
    });
    await compareScreenshot(page, file, actual);
  };

  await openDemoProject(page, { base: vite.base });
  await waitForToastsGone(page);
  await installVisualFonts(page);

  await openMarkupsItem(page, "item_floor_living");
  await capture("hero.png");

  // The Properties panel for the selected measurement, captured on its own so
  // the label-size spacing (the 10 px margin that replaced the label help
  // note, #427) is pinned even though hero.png also shows it at full width.
  await page.mouse.move(2, 2);
  await settlePage(page);
  await page.waitForTimeout(60);
  await compareScreenshot(
    page,
    "measurement-inspector.png",
    await page.locator("aside.inspector").screenshot(),
  );

  await page.keyboard.press("Escape");
  await openMarkupsItem(page, "item_cloud_dock", "draw");
  await page.getByRole("button", { name: "Layers" }).click();
  await page.waitForTimeout(200);
  await capture("markups.png");

  await page.evaluate(() => window.__gridscalr.store.clearSelection());
  await page.keyboard.press("a");
  const measureLayer = page.locator(".layer-row").filter({ hasText: "Measurements" }).first();
  await measureLayer.getByRole("button", { name: /Expand .?Measurements/ }).click();
  await page.waitForTimeout(200);
  await measureLayer.getByRole("button", { name: /Collapse .?Measurements/ }).click();
  await page.keyboard.press("v");

  await page.keyboard.press("Control+Alt+q");
  const orderWorkspace = page.locator(".tws");
  await orderWorkspace.waitFor({ state: "visible" });
  const orderView = page.locator("#tws-view-order");
  await orderView.waitFor({ state: "visible" });
  await orderView.getByLabel("Filter quantities by page").selectOption("all");
  await page.waitForTimeout(150);
  assert.equal(
    await page.locator(".quantity-dialog, .modal").count(),
    0,
    "the old order dialog shell must not open",
  );
  await capture("quantities.png");
  await closeTakeoffWorkspace(page);
  await orderWorkspace.waitFor({ state: "hidden" });

  await page.keyboard.press("Control+Alt+s");
  await page.locator(".schedules-more").click();
  await page.locator(".schedules-settings").click();
  const workspace = page.locator(".tws");
  await workspace.waitFor({ state: "visible" });
  assert.equal(
    await page.locator(".takeoff-dialog-window, .takeoff-settings-window").count(),
    0,
    "the workspace should replace the old takeoff dialog and settings hub",
  );
  await workspace.getByLabel("New object name").fill("Socket");
  await workspace.getByLabel("Object type").selectOption("count");
  await workspace.getByRole("button", { name: "Add object", exact: true }).click();
  await workspace.getByLabel("Count type name: Socket").waitFor();
  await page.waitForTimeout(300);
  await capture("count-types.png");
  await closeTakeoffWorkspace(page);
  assert.equal(await workspace.isVisible(), false, "Back should return to the drawing");

  await seedToolChest(page);
  await page.locator("[data-toolchest-btn]").click();
  await page.locator(".toolchest-panel").waitFor();
  await page.locator(".toolchest-tile-thumb").first().waitFor();
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll(".toolchest-tile-thumb")];
    return images.length >= 2 && images.every((image) => image.complete && image.naturalWidth > 0);
  });
  await capture("toolchest.png");

  const selectionSave = await openSelectionToolSaveDialog(page);
  await selectionSave.waitFor();
  await page.waitForTimeout(200);
  await capture("selection-tool.png");
  await page.keyboard.press("Escape");
  await selectionSave.waitFor({ state: "detached" });

  assert.equal(failed, false, "Visual regression differences were found.");
  console.log(
    update
      ? "Visual baselines updated: 7 screens."
      : `Visual regression passed: 7 screens, tolerance ${tolerance.maxDiffPixels} px / ${tolerance.maxChannelDelta} channel.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (vite) await vite.stop();
}
