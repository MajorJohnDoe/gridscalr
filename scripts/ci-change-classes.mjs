/**
 * Classifies the files a CI run changed so the fast lane can skip the browser,
 * Rust and desktop work on a docs-only change, and so the desktop matrix can
 * tell ordinary changes from a project schema change. The `changes` job in
 * `.github/workflows/ci.yml` runs this script with `fetch-depth: 0`, because it
 * needs the pull-request base or the push `before` commit in local history.
 *
 * The pure rules are exported so `tests/localCiTooling.test.ts` can prove the
 * classes, the initial-push range and the docs-only case without running git.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { invokedDirectly } from "./scriptEntry.mjs";

/** The all-zero SHA GitHub sends as `before` for a branch's first push. */
export const ALL_ZERO_SHA = "0".repeat(40);

/**
 * Frontend changes that need the browser, accessibility, touch, UI-scale,
 * visual, coverage and performance steps. `scripts/` is included because the
 * Playwright suites and their shared harness live there: a harness change has
 * to run the suites it drives. `.github/` and `fixtures/` are included because
 * a workflow edit changes how CI runs and the browser suites read fixtures.
 */
const UI_PATTERNS = [
  /^src\//,
  /^tests\//,
  /^public\//,
  /^scripts\//,
  /^\.github\//,
  /^fixtures\//,
  /^index\.html$/,
  /\.css$/,
  /^package\.json$/,
  /^package-lock\.json$/,
  /^vite\.config\.[cm]?[jt]s$/,
  /^tsconfig\.json$/,
  /^eslint\.config\.[cm]?[jt]s$/,
  /^\.prettierrc(?:\.json)?$/,
  /^prettier\.config\.[cm]?[jt]s$/,
  /^file-budgets\.json$/,
  /^rust-commands\.json$/,
  /^write-sites\.json$/,
];

/** Changes that need `cargo fmt`, `cargo check`, the Rust tests and the desktop build. */
const RUST_PATTERNS = [
  /^src-tauri\//,
  /^Cargo\.toml$/,
  /^Cargo\.lock$/,
  /^rust-commands\.json$/,
  /^rust-toolchain\.toml$/,
  /^\.github\/workflows\//,
];

/**
 * Changes that may be a project-file schema change. The `SCHEMA_VERSION` bump
 * lives in `src/model/types.ts`; migrations, integrity rules and the legacy
 * fixture corpus travel with it. These paths are treated as schema changes
 * conservatively, and the version comparison below also catches a bump that
 * somehow edits another file. When the class cannot be determined the safe
 * direction is `schema: true`, which lets the best-effort macOS job run.
 */
const SCHEMA_PATTERNS = [
  /^src\/model\/types\.ts$/,
  /^src\/model\/schema\d+Integrity\.ts$/,
  /^src\/io\/projectFile\/schema\d+\.ts$/,
  /^fixtures\/legacy\//,
];

/** Reads the `SCHEMA_VERSION` constant from a `types.ts` source text. */
export function schemaVersionFromSource(source) {
  const match = /export\s+const\s+SCHEMA_VERSION\s*=\s*(\d+)/.exec(String(source ?? ""));
  return match ? Number(match[1]) : null;
}

/** True when the two sources differ in schema version or either is unreadable. */
export function schemaVersionChanged(baseSource, headSource) {
  const base = schemaVersionFromSource(baseSource);
  const head = schemaVersionFromSource(headSource);
  if (base === null || head === null) return true;
  return base !== head;
}

/**
 * Returns whether each changed path needs the `ui`, `rust` and `schema` lanes.
 * `schemaVersionDiff` is the result of comparing `SCHEMA_VERSION` on the base
 * and head commits; an unreadable comparison is passed as `true`.
 */
export function classifyChanges(files, { schemaVersionDiff = false } = {}) {
  let ui = false;
  let rust = false;
  let schema = schemaVersionDiff;
  for (const file of files) {
    if (!ui && UI_PATTERNS.some((pattern) => pattern.test(file))) ui = true;
    if (!rust && RUST_PATTERNS.some((pattern) => pattern.test(file))) rust = true;
    if (!schema && SCHEMA_PATTERNS.some((pattern) => pattern.test(file))) schema = true;
  }
  return { ui, rust, schema };
}

/**
 * Resolves the commit range and whether every tracked file must be treated as
 * changed. A pull request uses its base and head SHAs; a merge group uses its
 * base and head SHAs; a push uses `before` and `sha`. A first push (`before` is
 * all zeros or empty) and a malformed pull request or merge group fall back to
 * the whole tree, which is the safe direction: it runs every lane instead of
 * skipping one.
 */
export function resolveDiffRange({ eventName, before, sha, pullRequest, mergeGroup }) {
  if (eventName === "pull_request") {
    const base = pullRequest?.base?.sha;
    const head = pullRequest?.head?.sha;
    if (!base || !head) return { base: null, head: sha ?? "", allFiles: true };
    return { base, head, allFiles: false };
  }
  if (eventName === "merge_group") {
    const base = mergeGroup?.base_sha;
    const head = mergeGroup?.head_sha;
    if (!base || !head) return { base: null, head: sha ?? "", allFiles: true };
    return { base, head, allFiles: false };
  }
  if (!before || before === ALL_ZERO_SHA) {
    return { base: null, head: sha ?? "", allFiles: true };
  }
  return { base: before, head: sha ?? "", allFiles: false };
}

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function splitFiles(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function changedFiles(range) {
  if (range.allFiles) return splitFiles(git(["ls-files"]));
  try {
    return splitFiles(git(["diff", "--name-only", range.base, range.head]));
  } catch (error) {
    console.warn(
      `Could not diff ${range.base}..${range.head}; treating every tracked file as changed.`,
      error.message,
    );
    return splitFiles(git(["ls-files"]));
  }
}

function readEvent(eventPath) {
  if (!eventPath) return {};
  try {
    return JSON.parse(readFileSync(eventPath, "utf8"));
  } catch (error) {
    console.warn(`Could not read ${eventPath}; treating all files as changed.`, error.message);
    return {};
  }
}

/**
 * The safe classification when the diff or event handling fails. A `changes`
 * job that errors would skip the jobs that `need` it, which removes the
 * required checks instead of running them; the fallback runs every lane. An
 * unwritable `GITHUB_OUTPUT` is a different case: it fails the job, because
 * empty outputs would silently skip the heavy lane.
 */
export const FALLBACK_CLASSES = Object.freeze({ ui: true, rust: true, schema: true });

function emitClasses(classes) {
  console.log(`ui=${classes.ui}, rust=${classes.rust}, schema=${classes.schema}`);
  if (!process.env.GITHUB_OUTPUT) return;
  try {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `ui=${classes.ui}\nrust=${classes.rust}\nschema=${classes.schema}\n`,
    );
  } catch (error) {
    console.error(
      `::error::Could not write GITHUB_OUTPUT (${error instanceof Error ? error.message : error}); failing the changes job.`,
    );
    process.exitCode = 1;
  }
}

function schemaVersionDiffForRange(range) {
  try {
    if (!range.base) return true;
    const baseSource = git(["show", `${range.base}:src/model/types.ts`]);
    const headSource = git(["show", `${range.head}:src/model/types.ts`]);
    return schemaVersionChanged(baseSource, headSource);
  } catch (error) {
    console.warn(
      `Could not compare SCHEMA_VERSION (${error instanceof Error ? error.message.split(/\r?\n/)[0] : error}); treating schema as changed.`,
    );
    return true;
  }
}

function main() {
  let classes;
  try {
    const event = readEvent(process.env.GITHUB_EVENT_PATH);
    const range = resolveDiffRange({
      eventName: process.env.GITHUB_EVENT_NAME ?? "",
      before: event.before,
      sha: process.env.GITHUB_SHA ?? event.after,
      pullRequest: event.pull_request,
      mergeGroup: event.merge_group,
    });
    const files = changedFiles(range);

    console.log(
      range.allFiles
        ? `No usable diff range; classified all ${files.length} tracked files.`
        : `Classified ${files.length} changed files between ${range.base} and ${range.head}.`,
    );
    const schemaVersionDiff = range.allFiles ? true : schemaVersionDiffForRange(range);
    classes = classifyChanges(files, { schemaVersionDiff });
  } catch (error) {
    console.warn(
      `Could not classify changed files (${error instanceof Error ? error.message : error}); running every lane.`,
    );
    classes = FALLBACK_CLASSES;
  }
  emitClasses(classes);
}

if (invokedDirectly(import.meta.url)) main();
