import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  countCommands,
  declaredModules,
  evaluateRustModules,
  formatRustProblems,
} from "./rust-module-rules.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Foundation modules created by the robustness plan. They start with the
 * stricter ADR 0013 boundary; older features can be migrated later.
 */
const FOUNDATION_FEATURES = [
  "src/features/saveIntegrity",
  "src/features/sessionRecovery",
  "src/features/pageModel",
  "src/features/sourceStorage",
  "src/features/projectIntegrity",
  "src/features/statusOverview",
  "src/features/conflictedCopies",
  "src/features/pageReorder",
  "src/features/pageWindow",
  "src/features/pageFileDrop",
  "src/features/pageStatus",
  "src/features/pageMenu",
  "src/features/openPages",
  "src/features/listInteraction",
  "src/features/importProvenance",
  "src/features/layerTree",
  "src/features/countTypes",
  "src/features/derivedPdfCache",
  "src/features/schematics",
  "src/features/fields",
  "src/features/spaces",
  "src/features/schedules",
  "src/features/takeoffSettings",
  "src/features/dialogHost",
  "src/features/transientOverlay",
  "src/features/perfMonitor",
  "src/features/gestureRender",
  "src/features/tileCache",
  "src/features/displayLevels",
  "src/features/diagnostics",
  "src/features/launch",
  "src/features/projectImport",
  "src/features/projectPackage",
  "src/features/shareByEmail",
  "src/features/printSheet",
  "src/features/viewOnly",
  "src/features/lineContinuation",
  "src/features/measurementFlyout",
  "src/features/takeoffTemplates",
  "src/features/takeoffDialog",
  "src/features/railConnections",
  "src/features/quantities",
  "src/features/rawSvgRaster",
  "src/features/toolChest",
];

const frontendErrors = [];

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      files.push(...(await collect(absolute)));
    } else if (entry.name.endsWith(".ts")) {
      files.push(relative(root, absolute).split("\\").join("/"));
    }
  }
  return files;
}

function importedSpecifiers(text) {
  const specifiers = [];
  const pattern = /(?:from\s+|import\s*\()\s*["']([^"']+)["']/g;
  for (const match of text.matchAll(pattern)) specifiers.push(match[1]);
  return specifiers;
}

function isIndex(path, feature) {
  return path === feature || path === `${feature}/index` || path === `${feature}/index.ts`;
}

function featureFor(path) {
  return FOUNDATION_FEATURES.find((feature) => path === feature || path.startsWith(`${feature}/`));
}

const existingFeatures = [];
for (const feature of FOUNDATION_FEATURES) {
  if (!(await exists(resolve(root, feature)))) continue;
  existingFeatures.push(feature);
  if (!(await exists(resolve(root, feature, "index.ts")))) {
    frontendErrors.push(`${feature}: foundation feature is missing its public index.ts`);
  }
}

const files = await collect(resolve(root, "src"));
for (const file of files) {
  const text = await readFile(resolve(root, file), "utf8");
  for (const specifier of importedSpecifiers(text)) {
    if (!specifier.startsWith(".")) continue;
    const resolved = relative(root, resolve(root, dirname(file), specifier))
      .split("\\")
      .join("/")
      .replace(/\.ts$/, "");
    const feature = featureFor(resolved);
    if (!feature) continue;
    if (file.startsWith(`${feature}/`)) continue;
    if (isIndex(resolved, feature)) {
      if (file.startsWith("src/model/") || file.startsWith("src/io/")) {
        frontendErrors.push(
          `${file}: lower layer must not import ${feature}; keep shared rules in src/model`,
        );
      }
      continue;
    }
    frontendErrors.push(
      `${file}: import ${specifier} reaches into ${feature}; import the public ${feature} surface instead`,
    );
  }
}

/**
 * The Rust half (F-097): the frontend rules cannot see a Tauri module that
 * accumulated unrelated commands, because it is still inside its line budget.
 * The command cap and the module wiring live in rust-commands.json and
 * scripts/rust-module-rules.mjs.
 */
const rustRoot = resolve(root, "src-tauri", "src");
const rustFiles = [];
async function collectRust(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = resolve(directory, entry.name);
    if (entry.isDirectory()) await collectRust(absolute);
    else if (entry.name.endsWith(".rs")) {
      rustFiles.push(relative(root, absolute).split("\\").join("/"));
    }
  }
}
await collectRust(rustRoot);
rustFiles.sort();
const rustTexts = [];
const rustEntries = [];
for (const file of rustFiles) {
  const text = await readFile(resolve(root, file), "utf8");
  rustTexts.push(text);
  rustEntries.push({ file, commands: countCommands(text) });
}
const commandConfig = JSON.parse(await readFile(resolve(root, "rust-commands.json"), "utf8"));
const rust = evaluateRustModules({
  config: commandConfig,
  entries: rustEntries,
  declared: declaredModules(rustTexts),
});

const errors = [...frontendErrors, ...formatRustProblems(rust)];

if (errors.length) {
  console.error("Module boundary check failed:");
  for (const error of errors) console.error(error.startsWith("- ") ? error : `- ${error}`);
  console.error("See docs/adr/0013-module-first-foundation.md and rust-commands.json.");
  process.exit(1);
}

console.log(
  `Module boundary check passed: ${existingFeatures.length} foundation feature(s), ${files.length} source files scanned; ${rustFiles.length} Rust modules, ${rust.total} Tauri commands within their reviewed caps.`,
);
