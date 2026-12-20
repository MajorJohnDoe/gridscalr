/**
 * Aggregates the split frontend CI jobs into the single always-reporting
 * required check `Frontend tests and build`.
 *
 * The aggregator job needs every frontend job and carries only the
 * unconditional `if: always()` gate (no docs/draft/event skip condition), so it
 * always reports and fails on dependency failure or cancellation. This script
 * fails when any required job failed or was cancelled, or when a job was
 * skipped without an intended docs-only or draft condition. Skipped browser
 * shards and the performance job are expected only when no frontend file
 * changed or when the pull request is still a draft.
 *
 * The pure decision function is exported so `tests/ciWorkflow.test.ts` can prove
 * failures, cancellations, missing results and the docs-only/draft cases.
 */
import { CI_FRONTEND_JOB_IDS } from "./gate-steps.mjs";
import { invokedDirectly } from "./scriptEntry.mjs";

export const AGGREGATE_REQUIRED_JOB_IDS = Object.freeze(["changes", ...CI_FRONTEND_JOB_IDS]);

function isTrue(value) {
  return value === true || value === "true";
}

function isBooleanOutput(value) {
  return value === true || value === false || value === "true" || value === "false";
}

/**
 * Returns the list of aggregation problems for a `needs` context. An empty
 * list means every required frontend job succeeded or was skipped only for an
 * intended docs-only/draft reason.
 */
export function frontendAggregateProblems({
  needs,
  eventName = "",
  pullRequestDraft = false,
} = {}) {
  if (!needs || typeof needs !== "object" || Array.isArray(needs)) {
    return ["Missing needs context."];
  }
  const problems = [];
  const uiRaw = needs.changes?.outputs?.ui;
  const ui = isTrue(uiRaw);
  const draft = isTrue(pullRequestDraft);
  const intendedSkip = !ui || (eventName === "pull_request" && draft);

  for (const id of AGGREGATE_REQUIRED_JOB_IDS) {
    const result = needs[id]?.result;
    if (typeof result !== "string" || result.length === 0) {
      problems.push(`${id}: missing result`);
      continue;
    }
    if (result === "failure" || result === "cancelled") {
      problems.push(`${id}: ${result}`);
      continue;
    }
    if (result === "success") continue;
    if (result === "skipped") {
      if (id === "changes" || id === "frontend-guards") {
        problems.push(`${id}: unexpected skip`);
      } else if (!intendedSkip) {
        problems.push(`${id}: skipped without docs-only or draft condition`);
      }
      continue;
    }
    problems.push(`${id}: unexpected result ${result}`);
  }
  if (needs.changes?.result === "success" && !isBooleanOutput(uiRaw)) {
    problems.push("changes: missing ui output");
  }
  return problems;
}

function main() {
  let needs;
  try {
    needs = JSON.parse(process.env.NEEDS_JSON ?? "");
  } catch (error) {
    console.error(
      `Could not parse NEEDS_JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 54;
    return;
  }
  const problems = frontendAggregateProblems({
    needs,
    eventName: process.env.EVENT_NAME ?? "",
    pullRequestDraft: process.env.PR_DRAFT ?? false,
  });
  if (problems.length > 0) {
    console.error("Frontend aggregation failed:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log("Frontend checks passed, or were skipped for a docs-only/draft run.");
}

if (invokedDirectly(import.meta.url)) main();
