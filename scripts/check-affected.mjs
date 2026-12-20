/**
 * Runs the focused gate suites selected by changed files.
 *
 * Workers run `npm run check:local` plus this command before pushing;
 * `check:full` remains broad/release/offline verification. The default base is
 * `origin/main` (then `main`, then `HEAD`) and the diff includes branch
 * commits, staged changes, unstaged changes and untracked files. If git or the
 * base ref cannot be resolved, or any file is global/config/shared/unknown,
 * the conservative fallback selects every focused suite instead of skipping.
 */
import { execFileSync } from "node:child_process";
import { classifyAffectedFiles } from "./affected-rules.mjs";
import { formatStepCommand, getStep } from "./gate-steps.mjs";
import { resolveConcurrency, runGateSteps } from "./gate-runner.mjs";
import { invokedDirectly } from "./scriptEntry.mjs";

const USAGE = `Usage: node scripts/check-affected.mjs [options]

  --base <ref>       Diff against the merge base with <ref> (default:
                     GRIDSCALR_AFFECTED_BASE, origin/main, main, then HEAD).
  --list             Print the selected step ids, one per line, without running.
  --concurrency <n>  Parallel steps (default 1; focused suites stay safe).
  --help             Show this help.

Uncommitted tracked changes and untracked files are always included.`;

function parseArguments(argv) {
  const options = {
    base: process.env.GRIDSCALR_AFFECTED_BASE,
    concurrency: process.env.GRIDSCALR_GATE_CONCURRENCY ?? "1",
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help") options.help = true;
    else if (arg === "--list") options.list = true;
    else if (arg === "--base") options.base = argv[++index];
    else if (arg.startsWith("--base=")) options.base = arg.slice("--base=".length);
    else if (arg === "--concurrency") options.concurrency = argv[++index];
    else if (arg.startsWith("--concurrency="))
      options.concurrency = arg.slice("--concurrency=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function refExists(ref) {
  try {
    return git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]) !== "";
  } catch {
    return false;
  }
}

function defaultBase() {
  for (const candidate of ["origin/main", "main"]) {
    if (refExists(candidate)) return candidate;
  }
  return "HEAD";
}

function splitLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function collectChangedFiles(baseOption) {
  const base = baseOption || defaultBase();
  try {
    const mergeBase = splitLines(git(["merge-base", base, "HEAD"]))[0];
    if (!mergeBase) return { base, files: null, error: `No merge base with ${base}.` };
    const tracked = splitLines(git(["diff", "--name-only", mergeBase]));
    const untracked = splitLines(git(["ls-files", "--others", "--exclude-standard"]));
    return { base, mergeBase, files: [...new Set([...tracked, ...untracked])], error: null };
  } catch (error) {
    return {
      base,
      files: null,
      error: error instanceof Error ? error.message.split(/\r?\n/)[0] : String(error),
    };
  }
}

async function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }
  const collected = collectChangedFiles(options.base);
  if (collected.error) {
    console.warn(
      `Could not resolve changed files (${collected.error}); using the conservative fallback.`,
    );
  } else {
    console.log(
      `Changed files vs ${collected.base} (${collected.mergeBase}): ${collected.files.length}`,
    );
  }
  const plan = classifyAffectedFiles(collected.files, { diffFailed: Boolean(collected.error) });
  if (plan.fallback) {
    console.warn(
      "Conservative fallback selected every focused suite; no relevant suite is skipped.",
    );
  }
  if (options.list) {
    for (const stepId of plan.stepIds) console.log(stepId);
    return;
  }
  if (plan.stepIds.length === 0) {
    console.log(
      "No additional focused suites are required; npm run check:local covers the fast lane.",
    );
    return;
  }
  console.log(
    `Affected categories: ${plan.categories.join(", ")}; focused steps: ` +
      plan.stepIds.map((id) => formatStepCommand(getStep(id))).join(", "),
  );
  const concurrency = resolveConcurrency(options.concurrency, 1);
  const steps = plan.stepIds.map((id) => getStep(id));
  process.exitCode = await runGateSteps(steps, {
    label: "affected gate",
    concurrency,
    failFast: true,
  });
}

if (invokedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  });
}
