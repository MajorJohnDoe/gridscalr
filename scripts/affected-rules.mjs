/**
 * Pure changed-file classification for `npm run check:affected`.
 *
 * Maps changed paths to the focused gate steps a worker should run in addition
 * to `check:local`. Unknown, global, config and shared files never skip work:
 * they select the conservative fallback of every focused suite. The returned
 * step ids are ordered exactly as they appear in `gate-steps.mjs`.
 */
import { GATE_STEPS } from "./gate-steps.mjs";

const SAVE_PAGE_SOURCE_PATTERNS = [
  /^src\/io\//,
  /^src\/model\/(?:pages|pageList|documents|integrity|types|metadata|layerHierarchy|schema\d+Integrity)\.ts$/,
  /^src\/state\//,
  /^src\/features\/(?:saveIntegrity|sourceStorage|sessionRecovery|pageModel|projectIntegrity|conflictedCopies|projectPackage|projectImport)\//,
  /^src\/app\/(?:projectImport|documentImport|packageFlows|sourceStorageHost|documentFlows|pageFlows|pageActions|sheetFlows|droppedDrawingFlows)/,
  /^tests\/robustness\//,
  /^fixtures\/legacy\//,
];

const UI_PATTERNS = [/^src\//, /^public\//, /^index\.html$/, /^fixtures\//, /^dev\//];

const RUST_PATTERNS = [/^src-tauri\//, /^rust-toolchain\.toml$/];

const VISUAL_CAPTURE_PATTERNS = [
  /^docs\/screenshots\//,
  /^docs\/theme-preview\//,
  /^tests\/visual\//,
  /^scripts\/(?:capture-docs|capture-docs-shots|docs-capture-|docs-fingerprint|capture-site-shots|visual-regression)/,
];

const GLOBAL_PATTERNS = [
  /^\.github\//,
  /^\.opencode\//,
  /^security\//,
  /^package(?:-lock)?\.json$/,
  /^vite\.config\.[cm]?[jt]s$/,
  /^tsconfig\.json$/,
  /^eslint\.config\.[cm]?[jt]s$/,
  /^\.prettierrc(?:\.json)?$/,
  /^prettier\.config\.[cm]?[jt]s$/,
  /^file-budgets\.json$/,
  /^write-sites\.json$/,
  /^rust-commands\.json$/,
  /^scripts\//,
];

const KNOWN_NO_EXTRA_PATTERNS = [
  /^docs\//,
  /^site\//,
  /^tests\//,
  /^README\.md$/,
  /^CONTRIBUTING\.md$/,
  /^SECURITY\.md$/,
  /^CODE_OF_CONDUCT\.md$/,
  /^THIRD_PARTY_NOTICES\.md$/,
  /^LICENSE$/,
  /^AGENTS\.md$/,
];

const CATEGORY_STEPS = Object.freeze({
  "save-page-source": ["robustness"],
  ui: [
    "test-ui",
    "test-tabs",
    "test-import",
    "test-canvas",
    "test-count",
    "test-touch",
    "test-csp",
    "test-a11y",
    "test-touch-targets",
    "test-ui-scale",
    "test-visual",
  ],
  rust: ["rust-format", "rust-check", "rust-tests"],
  "visual-docs-capture": ["test-visual", "test-docs-capture"],
});

const STEP_ORDER = new Map(GATE_STEPS.map((step, index) => [step.id, index]));

export const AFFECTED_CATEGORY_NAMES = Object.freeze(Object.keys(CATEGORY_STEPS));

/** Every focused step used by the conservative fallback, in catalogue order. */
export const ALL_AFFECTED_STEP_IDS = Object.freeze(
  [...new Set(Object.values(CATEGORY_STEPS).flat())].sort(
    (left, right) => STEP_ORDER.get(left) - STEP_ORDER.get(right),
  ),
);

function matches(patterns, file) {
  return patterns.some((pattern) => pattern.test(file));
}

/** Normalizes a repository-relative changed path. */
export function normalizeChangedPath(file) {
  return String(file).replaceAll("\\", "/").replace(/^\.\//, "").trim();
}

function categoriesForFile(file) {
  const categories = new Set();
  let fallback = false;
  const visual = matches(VISUAL_CAPTURE_PATTERNS, file);
  if (visual) categories.add("visual-docs-capture");
  const script = file.startsWith("scripts/");
  if (script && !visual) {
    // Any other script can change the gate, harness or a suite; never guess.
    fallback = true;
  } else if (!script && matches(GLOBAL_PATTERNS, file)) {
    fallback = true;
  } else if (!script) {
    if (matches(RUST_PATTERNS, file)) categories.add("rust");
    if (matches(SAVE_PAGE_SOURCE_PATTERNS, file)) categories.add("save-page-source");
    if (matches(UI_PATTERNS, file)) categories.add("ui");
    if (categories.size === 0 && !matches(KNOWN_NO_EXTRA_PATTERNS, file)) {
      fallback = true;
    }
  }
  return { categories, fallback };
}

/**
 * Classifies changed files into categories and focused step ids. A global,
 * config, shared, unknown or failed-diff input sets `fallback: true` and
 * selects every focused suite.
 */
export function classifyAffectedFiles(files, { diffFailed = false } = {}) {
  const normalized = [...new Set((files ?? []).map(normalizeChangedPath).filter(Boolean))];
  const categories = new Set();
  let fallback = diffFailed;
  for (const file of normalized) {
    const result = categoriesForFile(file);
    for (const category of result.categories) categories.add(category);
    if (result.fallback) fallback = true;
  }
  if (diffFailed) fallback = true;
  let stepIds;
  if (fallback) {
    stepIds = [...ALL_AFFECTED_STEP_IDS];
    categories.add("fallback");
  } else {
    const selected = new Set();
    for (const category of categories) {
      for (const stepId of CATEGORY_STEPS[category]) selected.add(stepId);
    }
    stepIds = [...selected].sort((left, right) => STEP_ORDER.get(left) - STEP_ORDER.get(right));
  }
  return {
    files: normalized,
    categories: [...categories].sort(),
    stepIds,
    fallback,
  };
}

/** Convenience wrapper returning only the focused step ids. */
export function affectedStepIds(files, options) {
  return classifyAffectedFiles(files, options).stepIds;
}
