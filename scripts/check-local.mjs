/**
 * Runs the pre-push gate.
 *
 * `npm run check:local` is the fast lane: every guard script, documentation,
 * the site build and check, formatting, lint, translations, themes, the type
 * check, the full Vitest unit suite and the production build. It does not need
 * Chromium, Rust or the network.
 *
 * `npm run check:full` adds the dependency audit, every browser and
 * accessibility gate, the performance budget and the Rust format, check and
 * test commands. Both stop at the first failure and return a non-zero exit.
 */
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { invokedDirectly } from "./scriptEntry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_TAURI = join(ROOT, "src-tauri");
const BIN = join(ROOT, "node_modules", ".bin");

const LOCAL_STEPS = [
  ["App versions", "npm", ["run", "check:versions"]],
  ["File budgets", "npm", ["run", "check:file-budgets"]],
  ["Write sites", "npm", ["run", "check:write-sites"]],
  ["Module boundaries", "npm", ["run", "check:modules"]],
  ["Import cycles", "npm", ["run", "check:cycles"]],
  ["Security policy", "npm", ["run", "check:security"]],
  ["Action pins", "npm", ["run", "check:actions"]],
  ["Documentation", "npm", ["run", "check:docs"]],
  ["Site build", "npm", ["run", "site:build"]],
  ["Site check", "npm", ["run", "site:check"]],
  ["Formatting", "npm", ["run", "format:check"]],
  ["Lint", "npm", ["run", "lint"]],
  ["Translations", "npm", ["run", "check:i18n"]],
  ["Themes", "npm", ["run", "check:themes"]],
  ["Type check", join(BIN, "tsc"), ["--noEmit"]],
  ["Unit tests", "npm", ["test", "--", "--run"]],
  ["Robustness suite", "npm", ["run", "test:robustness"]],
  ["Production build", "npm", ["run", "build"]],
];

const FULL_STEPS = [
  ["Dependency audit", "npm", ["run", "check:dependencies"]],
  ["Coverage", "npm", ["run", "test:coverage"]],
  ["Browser smoke", "npm", ["run", "test:ui"]],
  ["Open-pages tabs", "npm", ["run", "test:tabs"]],
  ["Project import", "npm", ["run", "test:import"]],
  ["Canvas regression", "npm", ["run", "test:canvas"]],
  ["Count workflow", "npm", ["run", "test:count"]],
  ["Touch regression", "npm", ["run", "test:touch"]],
  ["CSP regression", "npm", ["run", "test:csp"]],
  ["Accessibility", "npm", ["run", "test:a11y"]],
  ["Touch targets", "npm", ["run", "test:touch-targets"]],
  ["UI scale", "npm", ["run", "test:ui-scale"]],
  ["Visual regression", "npm", ["run", "test:visual"]],
  ["Performance budget", "npm", ["run", "check:performance"]],
  ["Rust format", "cargo", ["fmt", "--check"], SRC_TAURI],
  ["Rust check", "cargo", ["check"], SRC_TAURI],
  ["Rust tests", "cargo", ["test", "--lib"], SRC_TAURI],
];

const USAGE = `Usage: node scripts/check-local.mjs [--full]

  --full  Also run the dependency audit, coverage, the browser and
          accessibility suites, the performance budget and the Rust format,
          check and test commands.
  --help  Show this help.

Without --full this is the pre-push gate: guards, docs, site build and check,
format, lint, translations, themes, the type check, the unit and robustness
suites and the production build.`;

/**
 * On Windows npm and the `node_modules/.bin` entries are `.cmd` shims, while
 * `cargo` is a real `.exe` from rustup. Only the shims may gain `.cmd`.
 */
export function commandFor(name, platform = process.platform) {
  if (platform !== "win32" || name.endsWith(".cmd")) return name;
  const isShim =
    name === "npm" || name === "npx" || /(^|[\\/])node_modules[\\/]\.bin[\\/][^\\/]+$/.test(name);
  return isShim ? `${name}.cmd` : name;
}

function runStep(name, command, args, cwd = ROOT) {
  return new Promise((resolvePromise, reject) => {
    console.log(`\n> ${name}: ${command} ${args.join(" ")}`);
    const child = spawn(commandFor(command), args, {
      cwd,
      stdio: "inherit",
      env: process.env,
      shell: process.platform === "win32",
    });
    child.on("error", reject);
    child.on("close", (code, signal) => resolvePromise(code ?? (signal ? 1 : 0)));
  });
}

function seconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log(USAGE);
    return;
  }
  const unknown = args.filter((arg) => arg !== "--full");
  if (unknown.length > 0) {
    console.error(`Unknown argument: ${unknown.join(" ")}`);
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const full = args.includes("--full");
  const steps = full ? [...LOCAL_STEPS, ...FULL_STEPS] : LOCAL_STEPS;
  const label = full ? "full gate" : "local gate (fast lane)";
  console.log(`GridScalr ${label}: ${steps.length} steps`);

  const started = performance.now();
  let passed = 0;

  for (const [index, [name, command, commandArgs, cwd]] of steps.entries()) {
    const stepStarted = performance.now();
    let code;
    try {
      code = await runStep(name, command, commandArgs, cwd);
    } catch (error) {
      console.error(`\nFAIL ${name}: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
      return;
    }
    const elapsed = performance.now() - stepStarted;
    if (code !== 0) {
      const notRun = steps.length - index - 1;
      console.error(
        `\nFAIL ${name} (exit ${code}) after ${seconds(elapsed)}; ` +
          `${passed} passed, ${notRun} not run.`,
      );
      process.exitCode = code;
      return;
    }
    passed += 1;
    console.log(`PASS ${name} (${seconds(elapsed)})`);
  }

  console.log(`\nPASS ${passed}/${steps.length} steps in ${seconds(performance.now() - started)}.`);
}

if (invokedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  });
}
