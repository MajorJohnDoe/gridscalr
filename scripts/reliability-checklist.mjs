/**
 * Diff-triggered reliability checklist (advisory, observe-only).
 *
 * Each row derives from a real GridScalr incident, fix or review finding. The
 * script selects rows whose file triggers match the changed files and prints
 * the check to run plus the incident/issue link. It never blocks a change:
 * the output is advisory guidance for the author and reviewer.
 *
 *   node scripts/reliability-checklist.mjs --files src/model/quantity.ts
 *   node scripts/reliability-checklist.mjs --base origin/main
 *
 * The pickled rows live here as data so tests can prove known triggers and the
 * no-trigger case; docs/reliability-checklist.md carries the human table.
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

function invokedDirectly(moduleUrl) {
  return Boolean(process.argv[1]) && moduleUrl === pathToFileURL(process.argv[1]).href;
}

/**
 * Real rows derived from committed GridScalr incidents/reverts. A row is
 * selected when any changed path matches one of its trigger patterns.
 */
export const RELIABILITY_ROWS = Object.freeze([
  {
    id: "project-file-migration",
    trigger: "Project file, schema, migration or fixture changes",
    patterns: [
      /^src\/io\/projectFile\//,
      /^src\/model\/(?:integrity|schema\d+Integrity|types|pages|pageList|documents)\.ts$/,
      /^fixtures\/legacy\//,
      /^scripts\/make-legacy-fixtures\.mjs$/,
    ],
    check:
      "npm run test:robustness (schema 1-34 corpus, round-trip and invalid-reference reporting)",
    incident: "https://github.com/MajorJohnDoe/gridscalr/pull/110 (0.19.1 save/PDF export failure)",
  },
  {
    id: "svg-toolchest-rendering",
    trigger: "SVG sanitizer, paint, clip or Tool Chest vector rendering changes",
    patterns: [
      /^src\/model\/svg/,
      /^src\/features\/rawSvgRaster\//,
      /^src\/features\/toolChest\/(?:model\/(?:svg|rawSvg|image)|io\/svg|.*svg)/,
      /^src\/features\/toolChest\/(?:.*\/)?[^/]*rawSvg[^/]*\.ts$/i,
      /^src\/pdf\/export\//,
    ],
    check:
      "npx vitest run tests/svgClipPath.test.ts tests/svgClipRender.test.ts tests/svgPaint.test.ts tests/svgStrokeWidthCompat.test.ts tests/rawSvgRasterModel.test.ts",
    incident:
      "https://github.com/MajorJohnDoe/gridscalr/issues/601 (SVG compatibility and render-parity fixes #592-#601)",
  },
  {
    id: "page-layer-scope",
    trigger: "Page identity, layer scope, pointer or layer action changes",
    patterns: [
      /^src\/model\/(?:pages|pageList|layerHierarchy|layers|commands\/layers)\.ts$/,
      /^src\/state\/(?:projectPages|store|projectStore)\.ts$/,
      /^src\/features\/(?:pageModel|pageMenu|pageStatus|openPages|layerTree)\//,
      /^src\/canvas\/pointer\//,
      /^src\/ui\/layers\//,
    ],
    check: "npm run test:robustness && npm run test:canvas && npm run test:tabs",
    incident:
      "https://github.com/MajorJohnDoe/gridscalr/issues/107 (page-scoped target-layer picker listed layers from other pages)",
  },
  {
    id: "export-report-units",
    trigger: "PDF, report, CSV/XLSX export or quantity/unit changes",
    patterns: [
      /^src\/pdf\//,
      /^src\/report\//,
      /^src\/model\/(?:quantity|units|geometry|measure|area|export)\.ts$/,
      /^src\/features\/(?:printSheet|shareByEmail|schedules\/sources)\//,
    ],
    check:
      "npx vitest run tests/pdfExport.test.ts tests/quantity.test.ts tests/report.test.ts && npm run test:visual",
    incident:
      "https://github.com/MajorJohnDoe/gridscalr/issues/257 (OCG nesting read flat by pdf.js/Firefox)",
  },
  {
    id: "ui-dialog-theme",
    trigger: "Dialog, panel, theme, accessibility or scrollbar changes",
    patterns: [
      /^src\/ui\//,
      /^src\/styles\//,
      /^src\/theme\//,
      /^src\/features\/.*\/ui/,
      /^src\/canvas\/CanvasView\.ts$/,
      /^public\/boot-theme\.js$/,
    ],
    check:
      "npm run test:a11y && npm run test:touch-targets && npm run test:ui-scale && npm run test:visual",
    incident:
      "https://github.com/MajorJohnDoe/gridscalr/issues/496 (Markups scrollbar thumb covered and nearly invisible)",
  },
  {
    id: "desktop-shell-rust",
    trigger: "Tauri shell, IPC, Windows path or Rust command changes",
    patterns: [
      /^src-tauri\//,
      /^src\/io\/(?:platform|platformError|writeGuard)\.ts$/,
      /^src\/features\/projectPackage\/ipc\.ts$/,
      /^security\/policy\.json$/,
    ],
    check:
      "cargo fmt --check && cargo check && cargo test --lib (in src-tauri); npm run tauri build -- --no-bundle once",
    incident:
      "https://github.com/MajorJohnDoe/gridscalr/issues/199 (Windows path guard cases and cross-platform Rust tests)",
  },
  {
    id: "agent-workflow-gates",
    trigger: "Agent rules, CI workflow, gate script or policy test changes",
    patterns: [
      /^\.github\//,
      /^\.opencode\//,
      /^AGENTS\.md$/,
      /^docs\/plan\/conductor-prompt\.md$/,
      /^security\//,
      /^scripts\//,
      /^tests\//,
    ],
    check:
      "npm run check:local && npm run check:affected (and npm run check:full for gate/CI changes)",
    incident:
      "https://github.com/MajorJohnDoe/gridscalr/issues/458 (gate follow-up hardening and reverted regression attempt)",
  },
]);

/** Returns rows whose trigger patterns match any changed file. */
export function selectReliabilityRows(files, rows = RELIABILITY_ROWS) {
  const normalized = [
    ...new Set(
      (files ?? [])
        .map((file) => String(file).replaceAll("\\", "/").replace(/^\.\//, "").trim())
        .filter(Boolean),
    ),
  ];
  const selected = [];
  for (const row of rows) {
    const matched = normalized.filter((file) => row.patterns.some((pattern) => pattern.test(file)));
    if (matched.length > 0) selected.push({ ...row, files: matched });
  }
  return selected;
}

/** Formats advisory observe output; never marks a run as failing. */
export function formatReliabilityChecklist(rows) {
  if (rows.length === 0) {
    return "Reliability checklist (advisory): no triggered rows for these changed files.";
  }
  const lines = [
    `Reliability checklist (advisory, observe only): ${rows.length} triggered row${rows.length === 1 ? "" : "s"}.`,
  ];
  for (const row of rows) {
    lines.push(`- ${row.id}: ${row.trigger}`);
    lines.push(`  files: ${row.files.join(", ")}`);
    lines.push(`  check: ${row.check}`);
    lines.push(`  incident: ${row.incident}`);
  }
  return lines.join("\n");
}

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function changedFilesFromBase(base) {
  const mergeBase = git(["merge-base", base, "HEAD"]).split(/\r?\n/)[0];
  const tracked = git(["diff", "--name-only", mergeBase]).split(/\r?\n/).filter(Boolean);
  const untracked = git(["ls-files", "--others", "--exclude-standard"])
    .split(/\r?\n/)
    .filter(Boolean);
  return [...new Set([...tracked, ...untracked])];
}

function parseArguments(argv) {
  const options = { base: "origin/main" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--files") options.files = (argv[++index] ?? "").split(",").filter(Boolean);
    else if (arg.startsWith("--files="))
      options.files = arg.slice("--files=".length).split(",").filter(Boolean);
    else if (arg === "--base") options.base = argv[++index] ?? options.base;
    else if (arg.startsWith("--base=")) options.base = arg.slice("--base=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
    return;
  }
  let files = options.files;
  if (!files) {
    try {
      files = changedFilesFromBase(options.base);
    } catch (error) {
      console.warn(
        `Could not resolve changed files (${error instanceof Error ? error.message.split(/\r?\n/)[0] : String(error)}).`,
      );
      files = [];
    }
  }
  const rows = selectReliabilityRows(files);
  console.log(formatReliabilityChecklist(rows));
  console.log(
    "Escalation: if the same failure persists after three fix attempts, stop and escalate to a human with the failing step and first error line.",
  );
}

if (invokedDirectly(import.meta.url)) main();
