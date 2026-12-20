/**
 * Pure parity rules comparing the local, full and CI channel membership in
 * `gate-steps.mjs`. Split out so the catalogue module stays focused and the
 * tests can prove that omitting one step from either side fails.
 */
import {
  CI_DEPENDENCY_STEP_IDS,
  CI_FAST_STEP_IDS,
  CI_FULL_FRONTEND_EXTRA_STEP_IDS,
  CI_RUST_STEP_IDS,
  FULL_EXTRA_STEP_IDS,
  GATE_STEPS,
  LOCAL_STEP_IDS,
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

/**
 * Proves the local, full and CI channel lists agree. Optional overrides let a
 * test prove that omitting one step from either side fails parity.
 */
export function parityProblems({
  local = LOCAL_STEP_IDS,
  ciFast = CI_FAST_STEP_IDS,
  fullExtra = FULL_EXTRA_STEP_IDS,
  ciFullFrontendExtra = CI_FULL_FRONTEND_EXTRA_STEP_IDS,
  ciRust = CI_RUST_STEP_IDS,
  ciDependencies = CI_DEPENDENCY_STEP_IDS,
} = {}) {
  const problems = [];
  const allLists = { local, ciFast, fullExtra, ciFullFrontendExtra, ciRust, ciDependencies };
  for (const [label, ids] of Object.entries(allLists)) {
    const seen = new Set();
    for (const id of ids) {
      if (!STEP_IDS.has(id)) problems.push(`${label}: unknown step ${id}`);
      if (seen.has(id)) problems.push(`${label}: duplicate step ${id}`);
      seen.add(id);
    }
  }
  problems.push(...listProblems("local vs ci-fast", local, ciFast));

  const ciJobOf = (id) => (STEP_IDS.has(id) ? getStep(id).ciJob : undefined);
  const frontendExpected = fullExtra.filter((id) => ciJobOf(id) === "frontend");
  const rustExpected = fullExtra.filter((id) => ciJobOf(id) === "rust");
  const dependenciesExpected = fullExtra.filter((id) => ciJobOf(id) === "dependencies");
  problems.push(
    ...listProblems("full frontend extras vs CI", frontendExpected, ciFullFrontendExtra),
  );
  problems.push(...listProblems("full Rust steps vs CI", rustExpected, ciRust));
  problems.push(
    ...listProblems("full dependency steps vs CI", dependenciesExpected, ciDependencies),
  );

  const full = [...local.filter((id) => id !== "unit-tests"), ...fullExtra];
  const fullFrontend = [...ciFast.filter((id) => id !== "unit-tests"), ...ciFullFrontendExtra];
  for (const [label, ids] of [
    ["local", local],
    ["ci-fast", ciFast],
    ["full", full],
    ["ci-full-frontend", fullFrontend],
  ]) {
    const coverage = ids.filter((id) => id === "coverage").length;
    const unit = ids.filter((id) => id === "unit-tests").length;
    if (label === "full" || label === "ci-full-frontend") {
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
