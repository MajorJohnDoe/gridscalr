/**
 * Executes gate steps from `gate-steps.mjs`.
 *
 * Independent steps run in a bounded pool, step output is buffered and printed
 * as one non-interleaved block when each step completes, and dependent steps
 * wait for their prerequisites. `failFast` (the default) stops scheduling new
 * steps after a failure; `--no-fail-fast` runs every remaining step and still
 * exits non-zero if any failed. Full-only steps are marked `exclusive` so
 * browser suites (shared Vite port) and cargo commands never overlap.
 */
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { commandFor } from "./command-resolution.mjs";
import { formatStepCommand, getChannel, getStep } from "./gate-steps.mjs";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_CONCURRENCY = 4;

/** Parses `--concurrency` or `GRIDSCALR_GATE_CONCURRENCY`; throws when invalid. */
export function resolveConcurrency(raw, fallback = DEFAULT_CONCURRENCY) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Concurrency must be a positive integer, got "${raw}".`);
  }
  return value;
}

/** Resolves a step's executable command, arguments and working directory. */
export function resolveStepExecution(step, extraArgs = []) {
  let args = [...step.args];
  if (extraArgs.length > 0) {
    if (step.tool === "npm" && args[0] === "run") args = [...args, "--", ...extraArgs];
    else args = [...args, ...extraArgs];
  }
  const command = commandFor(step.tool);
  const cwd = step.cwd ? resolve(ROOT, step.cwd) : ROOT;
  return { command, args, cwd };
}

/**
 * Runs an ordered list of step definitions with injected `execute(step)`.
 * Returns results in step order. A dependency that is absent is an error; a
 * failed dependency skips its dependents.
 */
export async function executeSteps(
  steps,
  {
    execute,
    concurrency = DEFAULT_CONCURRENCY,
    failFast = true,
    onStart,
    onComplete,
    now = () => performance.now(),
  } = {},
) {
  if (typeof execute !== "function") throw new Error("executeSteps needs an execute function.");
  const list = steps.map((step) => ({ ...step, dependsOn: [...(step.dependsOn ?? [])] }));
  const byId = new Map();
  for (const step of list) {
    if (byId.has(step.id)) throw new Error(`Duplicate gate step: ${step.id}`);
    byId.set(step.id, step);
  }
  for (const step of list) {
    for (const dependency of step.dependsOn) {
      if (!byId.has(dependency)) {
        throw new Error(`Step ${step.id} depends on missing step ${dependency}.`);
      }
    }
  }
  const state = new Map(list.map((step) => [step.id, "pending"]));
  const results = new Map();
  const running = new Map();
  let failureSeen = false;

  const record = (step, status, result, durationMs) => {
    const entry = {
      id: step.id,
      name: step.name,
      status,
      code: result.code ?? null,
      durationMs,
      output: result.output ?? "",
      skippedReason: result.skippedReason,
    };
    results.set(step.id, entry);
    if (status === "failed") failureSeen = true;
    onComplete?.(entry, step);
    return entry;
  };

  const start = (step) => {
    state.set(step.id, "running");
    onStart?.(step);
    const started = now();
    const promise = Promise.resolve()
      .then(() => execute(step))
      .then((result) => ({
        code: typeof result?.code === "number" ? result.code : 0,
        output: result?.output ?? "",
      }))
      .catch((error) => ({
        code: 1,
        output: error instanceof Error ? `${error.stack ?? error.message}\n` : `${String(error)}\n`,
      }))
      .then((result) => {
        const durationMs = Math.max(0, now() - started);
        const status = result.code === 0 ? "passed" : "failed";
        state.set(step.id, status);
        return record(step, status, result, durationMs);
      });
    const tracked = promise.finally(() => running.delete(step.id));
    running.set(step.id, tracked);
  };

  while (true) {
    // Propagate failed/skipped dependencies.
    let changed = true;
    while (changed) {
      changed = false;
      for (const step of list) {
        if (state.get(step.id) !== "pending") continue;
        const deps = step.dependsOn.map((id) => state.get(id));
        if (deps.includes("failed") || deps.includes("skipped")) {
          state.set(step.id, "skipped");
          record(step, "skipped", { skippedReason: "dependency did not pass" }, 0);
          changed = true;
        }
      }
    }

    if (!(failFast && failureSeen)) {
      for (const step of list) {
        if (state.get(step.id) !== "pending") continue;
        if (running.size >= concurrency) break;
        const deps = step.dependsOn.map((id) => state.get(id));
        if (deps.some((dep) => dep !== "passed")) continue;
        const runningExclusive = [...running.keys()].some((id) => byId.get(id)?.exclusive);
        if (step.exclusive && running.size > 0) continue;
        if (!step.exclusive && runningExclusive) continue;
        start(step);
      }
    }

    if (running.size === 0) break;
    await Promise.race([...running.values()]);
  }

  for (const step of list) {
    if (state.get(step.id) === "pending") {
      state.set(step.id, "skipped");
      record(
        step,
        "skipped",
        {
          skippedReason: failFast && failureSeen ? "fail-fast after an earlier failure" : "not run",
        },
        0,
      );
    }
  }
  return list.map((step) => results.get(step.id));
}

function seconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Formats the final pass/fail/skip summary. */
export function formatSummary(results, { label, concurrency, totalMs }) {
  const passed = results.filter((result) => result.status === "passed").length;
  const failed = results.filter((result) => result.status === "failed").length;
  const skipped = results.filter((result) => result.status === "skipped").length;
  const lines = [
    `${label}: ${passed}/${results.length} passed, ${failed} failed, ${skipped} skipped ` +
      `in ${seconds(totalMs)} (concurrency ${concurrency})`,
  ];
  for (const result of results) {
    const tag = result.status === "passed" ? "PASS" : result.status === "failed" ? "FAIL" : "SKIP";
    const duration = result.status === "skipped" ? "" : ` ${seconds(result.durationMs)}`;
    const reason =
      result.status === "skipped" && result.skippedReason ? ` (${result.skippedReason})` : "";
    lines.push(`  ${tag}  ${result.name.padEnd(24)}${duration}${reason}`);
  }
  return lines.join("\n");
}

/** Spawns one real step and buffers its combined output. */
export function spawnStep(step, extraArgs = []) {
  const { command, args, cwd } = resolveStepExecution(step, extraArgs);
  return new Promise((resolvePromise) => {
    const chunks = [];
    const child = spawn(command, args, {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
      shell: process.platform === "win32",
    });
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => chunks.push(chunk));
    child.on("error", (error) => {
      resolvePromise({ code: 1, output: `${error instanceof Error ? error.message : error}\n` });
    });
    child.on("close", (code, signal) => {
      resolvePromise({
        code: code ?? (signal ? 1 : 0),
        output: Buffer.concat(chunks).toString("utf8"),
      });
    });
  });
}

/**
 * Runs resolved step definitions, printing each completed step's buffered
 * output as one block, then the summary. Returns the process exit code.
 */
export async function runGateSteps(steps, { label, concurrency, failFast = true } = {}) {
  const limit = resolveConcurrency(concurrency);
  console.log(
    `GridScalr ${label}: ${steps.length} steps, concurrency ${limit}, ` +
      `${failFast ? "fail-fast" : "continue on failure"}`,
  );
  const started = performance.now();
  const results = await executeSteps(steps, {
    concurrency: limit,
    failFast,
    execute: (step) => spawnStep(step),
    onComplete(result, step) {
      if (result.status === "skipped") return;
      console.log(`\n> ${step.name}: ${formatStepCommand(step)}`);
      if (result.output) {
        process.stdout.write(result.output.endsWith("\n") ? result.output : `${result.output}\n`);
      }
      if (result.status === "passed") {
        console.log(`PASS ${step.name} (${seconds(result.durationMs)})`);
      } else {
        console.error(
          `FAIL ${step.name} (exit ${result.code}) after ${seconds(result.durationMs)}`,
        );
      }
    },
  });
  console.log(
    `\n${formatSummary(results, { label, concurrency: limit, totalMs: performance.now() - started })}`,
  );
  const failed = results.find((result) => result.status === "failed");
  if (!failed) return 0;
  return Number.isInteger(failed.code) && failed.code !== 0 ? failed.code : 1;
}

/** Runs one named channel. */
export async function runGateChannel(name, options = {}) {
  const channel = getChannel(name);
  const steps = channel.stepIds.map((id) => getStep(id));
  return runGateSteps(steps, { ...options, label: options.label ?? channel.label });
}
