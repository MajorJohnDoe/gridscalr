/**
 * Prepares a phase worktree for local verification.
 *
 * A worktree often symlinks `node_modules` from the primary checkout to save a
 * second install. That breaks the PDF.js worker import in Vitest: Vite resolves
 * `pdfjs-dist/build/pdf.worker.min.mjs?url` through the link's real path, which
 * sits outside the worktree root, and refuses it with `Denied ID`. Replacing
 * the link with a real install makes the full suite run in the worktree.
 *
 * The script only removes a symbolic link. A real `node_modules` is never
 * deleted, which keeps the primary checkout and a normal local checkout safe.
 */
import { spawn } from "node:child_process";
import { lstat, rmdir, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { invokedDirectly } from "./scriptEntry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const NODE_MODULES = join(ROOT, "node_modules");

const USAGE = `Usage: node scripts/worktree-setup.mjs [--browser]

  --browser  Install Chromium for the Playwright suites with the same
             retry and browser-only fallback as CI.
  --help     Show this help.

A real node_modules directory is left untouched. A symbolic link is replaced
with a real "npm ci --prefer-offline" install; a missing directory is installed.`;

/** What to do with the current `node_modules` entry. Pure so it can be tested. */
export function nodeModulesPlan(entry) {
  if (!entry) return { action: "install", reason: "node_modules is absent" };
  if (entry.isSymbolicLink) {
    return { action: "replace-symlink", reason: "node_modules is a symbolic link" };
  }
  if (entry.isDirectory) {
    return { action: "keep", reason: "node_modules is a real directory" };
  }
  return {
    action: "refuse",
    reason: "node_modules exists but is neither a directory nor a symbolic link",
  };
}

function commandFor(name) {
  if (process.platform !== "win32") return name;
  return name === "npm" || name === "npx" ? `${name}.cmd` : name;
}

/**
 * Runs one command with inherited output. A timeout kills the child and
 * resolves with the timeout code, so the browser install can repeat the CI
 * attempt pattern.
 */
function run(name, args, { cwd = ROOT, timeoutMs = 0 } = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(commandFor(name), args, {
      cwd,
      stdio: "inherit",
      env: process.env,
      shell: process.platform === "win32",
    });
    let timedOut = false;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            child.kill("SIGKILL");
          }, timeoutMs)
        : undefined;
    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      resolvePromise({ code: code ?? 1, timedOut });
    });
  });
}

async function lstatOrNull(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Removes only a link. On Windows a directory junction may need rmdir. */
async function removeNodeModulesLink(path) {
  try {
    await unlink(path);
  } catch (error) {
    if (error.code !== "EPERM" && error.code !== "EISDIR" && error.code !== "ENOTDIR") {
      throw error;
    }
    // rmdir removes a junction without touching the target's contents.
    await rmdir(path);
  }
}

async function installDependencies() {
  console.log("Installing dependencies with npm ci --prefer-offline...");
  const result = await run("npm", ["ci", "--prefer-offline"]);
  if (result.code !== 0) {
    throw new Error(`npm ci failed with exit code ${result.code}.`);
  }
}

async function installBrowser() {
  const phases = [
    {
      args: ["playwright", "install", "--with-deps", "chromium"],
      timeoutMs: 300_000,
      label: "with system packages",
    },
    {
      args: ["playwright", "install", "chromium"],
      timeoutMs: 240_000,
      label: "browser only",
    },
  ];
  for (const [phaseIndex, phase] of phases.entries()) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      console.log(`Installing Chromium ${phase.label} (attempt ${attempt}/3)...`);
      const result = await run("npx", phase.args, { timeoutMs: phase.timeoutMs });
      if (result.code === 0) {
        console.log("Chromium is installed.");
        return;
      }
      const kind = result.timedOut ? "timed out" : `exited with code ${result.code}`;
      console.warn(`Chromium install ${phase.label} ${kind} (attempt ${attempt}).`);
      const lastPhase = phaseIndex === phases.length - 1;
      if (!(lastPhase && attempt === 3)) await delay(attempt * 10_000);
    }
    if (phaseIndex === 0) {
      console.warn(
        "Falling back to the browser alone; system packages appear unavailable on this host.",
      );
    }
  }
  throw new Error("Playwright Chromium install failed after all attempts.");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.log(USAGE);
    return;
  }
  const unknown = args.filter((arg) => arg !== "--browser");
  if (unknown.length > 0) {
    console.error(`Unknown argument: ${unknown.join(" ")}`);
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const entry = await lstatOrNull(NODE_MODULES);
  const plan = nodeModulesPlan(
    entry && { isSymbolicLink: entry.isSymbolicLink(), isDirectory: entry.isDirectory() },
  );

  switch (plan.action) {
    case "keep":
      console.log(`${plan.reason}; leaving it alone.`);
      break;
    case "replace-symlink":
      console.log(`${plan.reason}; replacing it so Vite can resolve the PDF.js worker.`);
      await removeNodeModulesLink(NODE_MODULES);
      await installDependencies();
      break;
    case "install":
      console.log(`${plan.reason}; installing dependencies.`);
      await installDependencies();
      break;
    default:
      throw new Error(plan.reason);
  }

  if (args.includes("--browser")) await installBrowser();

  console.log("Worktree setup complete. Run npm run check:local before pushing.");
}

if (invokedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
