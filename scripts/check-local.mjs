/**
 * Runs the pre-push gate from the shared catalogue in `gate-steps.mjs`.
 *
 * `npm run check:local` is the fast lane: guards, documentation, site build and
 * check, formatting, lint, translations, themes, unit and robustness suites and
 * the production build (which includes the one `tsc --noEmit`). Independent
 * steps run in a bounded parallel pool with buffered, non-interleaved output
 * and fail-fast scheduling; dependent steps wait in order.
 *
 * `npm run check:full` uses the full channel: the local fast lane with unit
 * tests replaced by a single coverage run, plus the dependency audit, browser
 * and accessibility suites, performance budget and Rust commands. Full-only
 * steps are exclusive and run sequentially after the fast steps.
 */
import { getChannel, getStep } from "./gate-steps.mjs";
import { resolveConcurrency, runGateSteps } from "./gate-runner.mjs";
import { invokedDirectly } from "./scriptEntry.mjs";

const USAGE = `Usage: node scripts/check-local.mjs [options]

  --full               Run the full channel: dependency audit, coverage,
                       browser and accessibility suites, performance budget and
                       Rust format/check/test.
  --concurrency <n>    Maximum parallel fast-lane steps (default 4 or
                       GRIDSCALR_GATE_CONCURRENCY).
  --fail-fast          Stop scheduling after the first failure (default).
  --no-fail-fast       Run all remaining steps, then exit non-zero on failure.
  --help               Show this help.

Without --full this is the pre-push fast lane. CI runs the same catalogue
through scripts/run-gate.mjs and scripts/check:affected selects focused suites
for changed files.`;

function parseArguments(argv) {
  const options = { concurrency: process.env.GRIDSCALR_GATE_CONCURRENCY, failFast: true };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help") options.help = true;
    else if (arg === "--full") options.full = true;
    else if (arg === "--fail-fast") options.failFast = true;
    else if (arg === "--no-fail-fast") options.failFast = false;
    else if (arg === "--concurrency") options.concurrency = argv[++index];
    else if (arg.startsWith("--concurrency="))
      options.concurrency = arg.slice("--concurrency=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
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
  try {
    const concurrency = resolveConcurrency(options.concurrency);
    const channel = getChannel(options.full ? "full" : "local");
    const steps = channel.stepIds.map((id) => getStep(id));
    process.exitCode = await runGateSteps(steps, {
      label: channel.label,
      concurrency,
      failFast: options.failFast,
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (invokedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  });
}
