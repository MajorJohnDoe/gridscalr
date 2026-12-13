import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { shots, shotsForLocale } from "./capture-docs-shots.mjs";
import { serializeManifest } from "./capture-manifest.mjs";
import { captureLabels } from "./docs-capture-labels.mjs";
import { docsSourceFingerprint } from "./docs-fingerprint.mjs";
import { captureDocumentation } from "./docs-capture-flow.mjs";
import { launchBrowser, repoRoot as root, startVite } from "./ui-harness.mjs";

/**
 * Captures the documentation screenshots.
 *
 * `npm run docs:capture` writes `docs/screenshots/` and its manifest.
 * `npm run test:docs-capture` is the dry run: the same steps and the same
 * locators, written to a temporary folder, with no manifest and no change to
 * the committed screenshots. It fails on a broken locator between docs passes.
 *
 * `--locale sv` (the `docs:capture:sv` / `test:docs-capture:sv` scripts)
 * runs the same flow with the interface language set to Swedish, writing to
 * `docs/screenshots/sv/`. The English manifest entries stay untouched; the
 * Swedish entries are merged into `manifest.json` under `locales.sv`, so an
 * English capture never drops the Swedish set and vice versa. The default
 * English path is exactly what it was before the Swedish set existed. Each
 * locale's entries carry that locale's title, alt and description from
 * `capture-docs-shots.mjs` (`shotsForLocale`).
 */
const dryRun = process.argv.includes("--dry-run");
const localeIndex = process.argv.indexOf("--locale");
const locale = localeIndex >= 0 ? process.argv[localeIndex + 1] : "en";
captureLabels(locale); // Throws on an unsupported locale before anything is written.
const screenshotDir = resolve(root, "docs", "screenshots");
const outputDir = dryRun
  ? await mkdtemp(join(tmpdir(), "gridscalr-docs-capture-"))
  : locale === "en"
    ? screenshotDir
    : resolve(screenshotDir, locale);
const port = Number(process.env.GRIDSCALR_DOCS_PORT ?? 1420);
const viewport = { width: 1920, height: 1080 };
const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const manifestPath = resolve(screenshotDir, "manifest.json");

async function readCommittedManifest() {
  try {
    return JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    return null;
  }
}

function manifestFor(localeName, committed) {
  const englishShots = shotsForLocale("en");
  const base = {
    generatedAt: new Date().toISOString(),
    appVersion: packageJson.version,
    sourceFingerprint: null,
    viewport,
    project: "fixtures/demo-project.gridscalr",
    screenshots: englishShots,
  };
  if (localeName === "en") {
    return committed?.locales ? { ...base, locales: committed.locales } : base;
  }
  return {
    ...(committed ?? {}),
    ...base,
    screenshots: committed?.screenshots?.length ? committed.screenshots : englishShots,
    locales: {
      ...(committed?.locales ?? {}),
      [localeName]: {
        // Locale metadata comes from the catalogue's own strings for this
        // locale, never the English entries with only a file-prefix change.
        screenshots: shotsForLocale(localeName).map((shot) => ({
          ...shot,
          file: `${localeName}/${shot.file}`,
        })),
      },
    },
  };
}

let browser;
let vite;
try {
  vite = await startVite({ port });
  browser = await launchBrowser();
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });

  page.on("pageerror", (error) => {
    console.warn(`Page error: ${error.message}`);
  });

  await captureDocumentation(page, { outputDir, base: vite.base, locale });

  if (dryRun) {
    const files = await readdir(outputDir);
    if (files.filter((name) => name.endsWith(".png")).length !== shots.length) {
      throw new Error(`Dry run wrote ${files.length} files for ${shots.length} screenshots.`);
    }
    console.log(
      `Screenshot dry run passed: ${shots.length} screenshots in ${outputDir}; docs/screenshots/ is untouched.`,
    );
  } else {
    const manifest = manifestFor(locale, await readCommittedManifest());
    manifest.sourceFingerprint = await docsSourceFingerprint(root);
    await writeFile(manifestPath, serializeManifest(manifest));
    console.log(`Captured ${shots.length} screenshots in ${outputDir}`);
  }
} catch (error) {
  console.error(`Documentation screenshot ${dryRun ? "dry run" : "capture"} failed.`);
  console.error(
    "A locator or accessible name in scripts/docs-capture-flow.mjs no longer matches the app.",
  );
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await vite?.stop();
}
