/**
 * Pure parity rules comparing the local, full and CI channel membership in
 * `gate-steps.mjs`. Split out so the catalogue module stays focused and the
 * tests can prove that omitting one step from any side fails.
 */
import {
  CI_BROWSER_SHARDS,
  CI_DEPENDENCY_STEP_IDS,
  CI_FAST_STEP_IDS,
  CI_GUARDS_FULL_STEP_IDS,
  CI_PERFORMANCE_STEP_IDS,
  CI_RUST_STEP_IDS,
  FULL_EXTRA_STEP_IDS,
  GATE_STEPS,
  LOCAL_STEP_IDS,
  formatStepCommand,
  getStep,
} from "./gate-steps.mjs";

const STEP_IDS = new Set(GATE_STEPS.map((step) => step.id));

function sameList(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function listProblems(label, expected, actual) {
  const problems = [];
  for (const id of expected) {
    if (!actual.includes(id)) problems.push(`${label}: missing step ${id}`);
  }
  for (const id of actual) {
    if (!expected.includes(id)) problems.push(`${label}: unexpected step ${id}`);
  }
  if (problems.length === 0 && !sameList(expected, actual)) {
    problems.push(`${label}: step order differs`);
  }
  return problems;
}

function setProblems(label, expected, actual) {
  const problems = [];
  for (const id of expected) {
    if (!actual.includes(id)) problems.push(`${label}: missing step ${id}`);
  }
  for (const id of actual) {
    if (!expected.includes(id)) problems.push(`${label}: unexpected step ${id}`);
  }
  return problems;
}

/**
 * Proves the local, full and CI channel lists agree. Optional overrides let a
 * test prove that omitting one step from any side fails parity.
 */
export function parityProblems({
  local = LOCAL_STEP_IDS,
  ciFast = CI_FAST_STEP_IDS,
  fullExtra = FULL_EXTRA_STEP_IDS,
  ciGuardsFull = CI_GUARDS_FULL_STEP_IDS,
  browserShards = CI_BROWSER_SHARDS,
  ciPerformance = CI_PERFORMANCE_STEP_IDS,
  ciRust = CI_RUST_STEP_IDS,
  ciDependencies = CI_DEPENDENCY_STEP_IDS,
} = {}) {
  const problems = [];
  const allLists = {
    local,
    ciFast,
    fullExtra,
    ciGuardsFull,
    ciPerformance,
    ciRust,
    ciDependencies,
  };
  for (const [label, ids] of Object.entries(allLists)) {
    const seen = new Set();
    for (const id of ids) {
      if (!STEP_IDS.has(id)) problems.push(`${label}: unknown step ${id}`);
      if (seen.has(id)) problems.push(`${label}: duplicate step ${id}`);
      seen.add(id);
    }
  }
  problems.push(...listProblems("local vs ci-fast", local, ciFast));

  const browserIds = [];
  const shardIds = new Set();
  const shardJobs = new Set();
  for (const shard of browserShards) {
    if (!shard || typeof shard !== "object" || !Array.isArray(shard.stepIds)) {
      problems.push("browser shards: invalid shard definition");
      continue;
    }
    if (shardIds.has(shard.id)) problems.push(`browser shards: duplicate shard ${shard.id}`);
    shardIds.add(shard.id);
    if (shardJobs.has(shard.job)) problems.push(`browser shards: duplicate job ${shard.job}`);
    shardJobs.add(shard.job);
    if (!shard.job || !String(shard.job).startsWith("browser-")) {
      problems.push(`browser shards: job ${shard.job} must start with browser-`);
    }
    const seen = new Set();
    for (const id of shard.stepIds) {
      if (!STEP_IDS.has(id)) problems.push(`browser shards: unknown step ${id}`);
      if (seen.has(id)) problems.push(`browser shards: duplicate step ${id} in ${shard.id}`);
      if (browserIds.includes(id))
        problems.push(`browser shards: step ${id} in more than one shard`);
      seen.add(id);
      browserIds.push(id);
      if (STEP_IDS.has(id) && getStep(id).ciJob !== shard.job) {
        problems.push(`browser shards: ${id} ciJob must be ${shard.job}`);
      }
    }
  }
  const a11yShard = browserShards.find((shard) => shard?.id === "a11y");
  if (!a11yShard) problems.push("browser shards: missing isolated a11y shard");
  else if (
    !Array.isArray(a11yShard.stepIds) ||
    a11yShard.stepIds.length !== 1 ||
    a11yShard.stepIds[0] !== "test-a11y"
  ) {
    problems.push("browser shards: a11y must be its own shard running only test-a11y");
  }
  const groupedShards = browserShards.filter((shard) => shard?.id !== "a11y");
  if (groupedShards.length !== 2) {
    problems.push(
      `browser shards: expected 2 grouped browser shards, found ${groupedShards.length}`,
    );
  }

  const ciJobOf = (id) => (STEP_IDS.has(id) ? getStep(id).ciJob : undefined);
  const guardsExtraExpected = fullExtra.filter((id) => ciJobOf(id) === "frontend-guards");
  const guardsExpected = [...ciFast.filter((id) => id !== "unit-tests"), ...guardsExtraExpected];
  problems.push(...listProblems("full guards vs CI", guardsExpected, ciGuardsFull));

  const browserExpected = fullExtra.filter((id) => {
    const job = ciJobOf(id);
    return typeof job === "string" && job.startsWith("browser-");
  });
  problems.push(...setProblems("full browser steps vs CI", browserExpected, browserIds));

  const performanceExpected = fullExtra.filter((id) => ciJobOf(id) === "performance");
  problems.push(
    ...listProblems("full performance steps vs CI", performanceExpected, ciPerformance),
  );
  const rustExpected = fullExtra.filter((id) => ciJobOf(id) === "rust");
  problems.push(...listProblems("full Rust steps vs CI", rustExpected, ciRust));
  const dependenciesExpected = fullExtra.filter((id) => ciJobOf(id) === "dependencies");
  problems.push(
    ...listProblems("full dependency steps vs CI", dependenciesExpected, ciDependencies),
  );

  const full = [...local.filter((id) => id !== "unit-tests"), ...fullExtra];
  for (const [label, ids, expectCoverage] of [
    ["local", local, false],
    ["ci-fast", ciFast, false],
    ["full", full, true],
    ["ci-guards-full", ciGuardsFull, true],
  ]) {
    const coverage = ids.filter((id) => id === "coverage").length;
    const unit = ids.filter((id) => id === "unit-tests").length;
    if (expectCoverage) {
      if (coverage !== 1) problems.push(`${label}: expected exactly one coverage step`);
      if (unit !== 0) problems.push(`${label}: unit-tests must be replaced by coverage`);
    } else {
      if (unit !== 1) problems.push(`${label}: expected exactly one unit-tests step`);
      if (coverage !== 0) problems.push(`${label}: coverage is full-only`);
    }
  }
  for (const id of fullExtra) {
    if (STEP_IDS.has(id) && !ciJobOf(id)) problems.push(`full extra ${id}: missing ciJob`);
  }
  return problems;
}

/**
 * Checks that a workflow delegates a catalogue step to `run-gate.mjs` with the
 * expected extra arguments instead of copying the step's underlying command or
 * adding another invocation of the same step with different arguments. `runs`
 * is the list of `run:` scripts for the workflow or job under test.
 */
export function sharedStepInvocationProblems({
  file = "workflow",
  stepId,
  runs,
  extraArgs = [],
} = {}) {
  if (typeof stepId !== "string" || !STEP_IDS.has(stepId)) {
    return [`${file}: unknown gate step ${stepId}`];
  }
  if (!Array.isArray(runs)) return [`${file}: missing run commands`];
  if (!Array.isArray(extraArgs)) return [`${file}: extraArgs must be an array`];
  const expected =
    `node scripts/run-gate.mjs --step ${stepId}` +
    (extraArgs.length > 0 ? ` -- ${extraArgs.join(" ")}` : "");
  const commands = runs
    .map((run) =>
      String(run ?? "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
  const problems = [];
  const shared = commands.filter((run) => run === expected);
  if (shared.length === 0) problems.push(`${file}: missing shared invocation \`${expected}\``);
  if (shared.length > 1) problems.push(`${file}: duplicate shared invocation for step ${stepId}`);
  const escapedStep = stepId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stepSelector = new RegExp(`(?:^|\\s)--step(?:=|\\s+)${escapedStep}(?=\\s|$)`);
  const drifted = commands.filter(
    (run) => run !== expected && run.includes("scripts/run-gate.mjs") && stepSelector.test(run),
  );
  if (drifted.length > 0) {
    problems.push(
      `${file}: unexpected run-gate invocation for step ${stepId}: \`${drifted.join("`, `")}\``,
    );
  }
  const direct = formatStepCommand(getStep(stepId));
  if (commands.some((run) => run.includes(direct))) {
    problems.push(`${file}: bypasses the shared gate catalogue with \`${direct}\``);
  }
  return problems;
}
