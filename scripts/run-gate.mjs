/**
 * Generic CLI that runs a gate channel or single step from `gate-steps.mjs`.
 * CI invokes it so the workflow and local gates share one step catalogue.
 */
import { formatStepCommand, getChannel, getStep } from "./gate-steps.mjs";
// Channel membership and CI shard definitions live in gate-steps.mjs.
import { resolveConcurrency, resolveStepExecution, runGateSteps } from "./gate-runner.mjs";
import { invokedDirectly } from "./scriptEntry.mjs";

const USAGE = `Usage: node scripts/run-gate.mjs (--channel <name> | --step <id>) [options] [-- extra args]

  --channel <name>    Run a named channel from scripts/gate-steps.mjs: local,
                      full, ci-fast, ci-full-guards, the ci-browser-* shard
                      channels, ci-performance, ci-dependencies or ci-rust.
  --step <id>         Run one step id from scripts/gate-steps.mjs (repeatable).
  --concurrency <n>   Maximum parallel steps (default 4 or GRIDSCALR_GATE_CONCURRENCY).
  --fail-fast         Stop scheduling after the first failure (default).
  --no-fail-fast      Run every remaining step, then exit non-zero on failure.
  --help              Show this help.
  -- <args...>        Append arguments to the single selected step's command.`;

function parseArguments(argv) {
  const options = { concurrency: process.env.GRIDSCALR_GATE_CONCURRENCY, failFast: true };
  const channels = [];
  const stepIds = [];
  let extraArgs = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      extraArgs = argv.slice(index + 1);
      break;
    }
    if (arg === "--help") options.help = true;
    else if (arg === "--fail-fast") options.failFast = true;
    else if (arg === "--no-fail-fast") options.failFast = false;
    else if (arg === "--channel") channels.push(argv[++index]);
    else if (arg.startsWith("--channel=")) channels.push(arg.slice("--channel=".length));
    else if (arg === "--step") stepIds.push(argv[++index]);
    else if (arg.startsWith("--step=")) stepIds.push(arg.slice("--step=".length));
    else if (arg === "--concurrency") options.concurrency = argv[++index];
    else if (arg.startsWith("--concurrency="))
      options.concurrency = arg.slice("--concurrency=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (channels.some((value) => !value) || stepIds.some((value) => !value)) {
    throw new Error("--channel and --step need a value.");
  }
  if (channels.length > 1 || (channels.length > 0 && stepIds.length > 0)) {
    throw new Error("Choose one --channel or one or more --step options.");
  }
  return { ...options, channel: channels[0], stepIds, extraArgs };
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
  if (!options.channel && options.stepIds.length === 0) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  let label;
  let steps;
  try {
    if (options.channel) {
      const channel = getChannel(options.channel);
      steps = channel.stepIds.map((id) => getStep(id));
      label = channel.label;
    } else {
      steps = options.stepIds.map((id) => getStep(id));
      label = `step${steps.length === 1 ? "" : "s"} ${steps.map((step) => step.id).join(", ")}`;
    }
    const concurrency = resolveConcurrency(options.concurrency);
    if (options.extraArgs.length > 0) {
      if (steps.length !== 1 || options.channel) {
        throw new Error("Extra arguments after -- are only supported with a single --step.");
      }
      const [step] = steps;
      const { args } = resolveStepExecution(step, options.extraArgs);
      steps = [{ ...step, args }];
      label = `step ${step.id}`;
    }
    if (process.env.GRIDSCALR_GATE_DRY_RUN === "1") {
      for (const step of steps) console.log(`${step.id}\t${formatStepCommand(step)}`);
      return;
    }
    process.exitCode = await runGateSteps(steps, {
      label,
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
