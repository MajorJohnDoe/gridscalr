import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  AGGREGATE_REQUIRED_JOB_IDS,
  frontendAggregateProblems,
} from "../scripts/ci-frontend-aggregate.mjs";
import {
  CI_BROWSER_SHARDS,
  CI_FRONTEND_JOB_IDS,
  CI_FULL_FRONTEND_EXTRA_STEP_IDS,
  FULL_EXTRA_STEP_IDS,
  getChannel,
  getStep,
} from "../scripts/gate-steps.mjs";

interface WorkflowStep {
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
}

interface WorkflowJob {
  name?: string;
  needs?: string | string[];
  if?: string;
  "runs-on"?: string;
  "continue-on-error"?: boolean | string;
  "timeout-minutes"?: number;
  strategy?: { matrix?: { os?: string[] } };
  env?: Record<string, string>;
  steps?: WorkflowStep[];
}

interface WorkflowDocument {
  name?: string;
  on?: Record<string, unknown>;
  jobs?: Record<string, WorkflowJob>;
}

const root = resolve(__dirname, "..");
const workflowText = readFileSync(resolve(root, ".github/workflows/ci.yml"), "utf8");
const workflow = parse(workflowText) as WorkflowDocument;
const jobs = workflow.jobs ?? {};

function needsOf(job: WorkflowJob): string[] {
  if (Array.isArray(job.needs)) return job.needs;
  return job.needs ? [job.needs] : [];
}

function runText(job: WorkflowJob): string {
  return (job.steps ?? [])
    .map((step) => step.run ?? "")
    .filter(Boolean)
    .join("\n");
}

function jobSteps(job: WorkflowJob): WorkflowStep[] {
  return job.steps ?? [];
}

function normalized(value: string | undefined): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

describe("CI workflow graph", () => {
  it("keeps the required job names, triggers and merge-group support", () => {
    expect(workflow.name).toBe("CI");
    expect(workflow.on).toHaveProperty("push");
    expect(workflow.on).toHaveProperty("pull_request");
    expect(workflow.on).toHaveProperty("merge_group");
    expect(workflow.on).toHaveProperty("workflow_dispatch");
    const pullRequest = workflow.on?.pull_request as { types?: string[] } | undefined;
    expect(pullRequest?.types).toContain("ready_for_review");
    expect(jobs.frontend?.name).toBe("Frontend tests and build");
    expect(jobs.rust?.name).toBe("Rust format and check");
    expect(jobs["review-verdict"]?.name).toBe("Review verdict");
    const names = Object.values(jobs).map((job) => job.name);
    for (const name of ["Frontend tests and build", "Rust format and check", "Review verdict"]) {
      expect(names.filter((value) => value === name)).toHaveLength(1);
    }
    expect(jobs.rust?.if).toBeUndefined();
    expect(jobs["review-verdict"]?.if).toBeUndefined();
    expect(workflowText).toContain("scripts/review-verdict.mjs");
  });

  it("wires advisory evidence and reliability jobs on PR and merge groups from base rules", () => {
    for (const [key, name, script] of [
      ["verification-evidence", "Verification evidence", "verification-evidence.mjs"],
      ["reliability-checklist", "Reliability checklist", "reliability-checklist.mjs"],
    ] as const) {
      const job = jobs[key];
      expect(job, key).toBeDefined();
      expect(job?.name, key).toBe(name);
      expect(needsOf(job!), key).toEqual([]);
      expect(job?.if, key).toBeUndefined();
      expect(job?.["timeout-minutes"], key).toBeGreaterThan(0);
      const runs = runText(job!);
      expect(runs, key).toContain(`git cat-file -e "$BASE_SHA:scripts/${script}"`);
      expect(runs, key).toContain(
        `git show "$BASE_SHA:scripts/${script}" > "$RUNNER_TEMP/${script}"`,
      );
      expect(runs, key).toContain(`node "$RUNNER_TEMP/${script}"`);
      expect(runs, key).not.toContain(`node scripts/${script}`);
      const baseStep = job?.steps?.find((step) => (step.run ?? "").includes(`${script}"`));
      expect(baseStep?.env?.BASE_SHA, key).toContain("github.event.pull_request.base.sha");
      expect(baseStep?.env?.BASE_SHA, key).toContain("github.event.merge_group.base_sha");
      expect(
        job?.steps?.some(
          (step) => step.with?.fetch_depth === 0 || step.with?.["fetch-depth"] === 0,
        ),
        key,
      ).toBe(true);
    }
    const evidence = jobs["verification-evidence"];
    const evidenceStep = jobSteps(evidence!).find((step) =>
      (step.run ?? "").includes("verification-evidence.mjs"),
    );
    expect(evidenceStep?.env?.VERIFICATION_EVIDENCE_MODE).toBe(
      "${{ vars.VERIFICATION_EVIDENCE_MODE }}",
    );
    expect(evidenceStep?.env?.BASE_SHA).toContain("github.event.pull_request.base.sha");
    expect(evidenceStep?.env?.BASE_SHA).toContain("github.event.merge_group.base_sha");
    expect(jobs.frontend && needsOf(jobs.frontend)).not.toContain("verification-evidence");
    expect(jobs.frontend && needsOf(jobs.frontend)).not.toContain("reliability-checklist");
    expect(workflowText).not.toMatch(/verification-evidence:[\s\S]*?paths:/);
  });

  it("aggregates every frontend job in an always-running required check", () => {
    const aggregator = jobs.frontend;
    expect(aggregator).toBeDefined();
    expect(aggregator?.name).toBe("Frontend tests and build");
    // `always()` is the unconditional gate: GitHub otherwise skips a dependent
    // job when a needed job fails or is skipped, and a skipped required check
    // counts as success. There must be no docs/draft/event condition here.
    expect(normalized(aggregator?.if)).toBe("always()");
    expect(normalized(aggregator?.if)).not.toContain("needs.");
    expect(aggregator?.["timeout-minutes"]).toBeGreaterThan(0);
    expect(new Set(needsOf(aggregator!))).toEqual(new Set(["changes", ...CI_FRONTEND_JOB_IDS]));
    const aggregateStep = jobSteps(aggregator!).find((step) =>
      (step.run ?? "").includes("node scripts/ci-frontend-aggregate.mjs"),
    );
    expect(aggregateStep).toBeDefined();
    expect(normalized(aggregateStep?.env?.NEEDS_JSON)).toBe("${{ toJSON(needs) }}");
    expect(aggregateStep?.env).toHaveProperty("EVENT_NAME");
    expect(aggregateStep?.env).toHaveProperty("PR_DRAFT");
    expect(runText(aggregator!)).not.toContain("npm ci");
    expect(runText(aggregator!)).not.toContain("playwright install");
  });

  it("runs guards fast or full and browser shards in parallel Chromium-only jobs", () => {
    const guards = jobs["frontend-guards"];
    expect(guards).toBeDefined();
    expect(needsOf(guards!)).toContain("changes");
    expect(guards?.if).toBeUndefined();
    expect(guards?.env?.RUN_BROWSER).toContain("needs.changes.outputs.ui == 'true'");
    expect(guards?.env?.RUN_BROWSER).toContain("github.event.pull_request.draft == false");
    expect(guards?.env?.RUN_BROWSER).toContain("github.event_name != 'pull_request'");
    const guardRuns = jobSteps(guards!);
    expect(
      guardRuns.some(
        (step) =>
          (step.run ?? "").includes("node scripts/run-gate.mjs --channel ci-fast") &&
          step.if === "env.RUN_BROWSER != 'true'",
      ),
    ).toBe(true);
    expect(
      guardRuns.some(
        (step) =>
          (step.run ?? "").includes("node scripts/run-gate.mjs --channel ci-full-guards") &&
          step.if === "env.RUN_BROWSER == 'true'",
      ),
    ).toBe(true);
    expect(runText(guards!)).not.toContain("playwright install");
    expect(guards?.["timeout-minutes"]).toBeGreaterThan(0);

    for (const shard of CI_BROWSER_SHARDS) {
      const job = jobs[shard.job];
      expect(job, shard.job).toBeDefined();
      expect(needsOf(job!), shard.job).toContain("changes");
      expect(job?.if, shard.job).toContain("needs.changes.outputs.ui == 'true'");
      expect(job?.if, shard.job).toContain("github.event.pull_request.draft == false");
      expect(job?.["timeout-minutes"], shard.job).toBeGreaterThan(0);
      expect(runText(job!), shard.job).toContain(
        `node scripts/run-gate.mjs --channel ${shard.channel}`,
      );
      const install = jobSteps(job!).find((step) =>
        (step.run ?? "").includes("playwright install"),
      );
      expect(install, shard.job).toBeDefined();
      expect(install?.run, shard.job).toContain("playwright install --with-deps chromium");
      expect(install?.run, shard.job).toContain("playwright install chromium");
      expect(install?.run, shard.job).not.toMatch(/webkit|firefox/i);
    }
    expect(getChannel("ci-browser-a11y").stepIds).toEqual(["test-a11y"]);
    for (const shard of CI_BROWSER_SHARDS.filter((entry) => entry.id !== "a11y")) {
      expect(shard.stepIds).not.toContain("test-a11y");
    }

    const performance = jobs.performance;
    expect(performance).toBeDefined();
    expect(needsOf(performance!)).toContain("changes");
    expect(performance?.if).toContain("needs.changes.outputs.ui == 'true'");
    expect(runText(performance!)).toContain("node scripts/run-gate.mjs --channel ci-performance");
    const performanceInstall = jobSteps(performance!).find((step) =>
      (step.run ?? "").includes("playwright install"),
    );
    expect(performanceInstall?.run).toContain("playwright install --with-deps chromium");
    expect(workflowText).not.toMatch(/playwright install[^\n]*(webkit|firefox)/i);
  });

  it("runs each frontend full step exactly once across the CI channels", () => {
    const channels = [
      "ci-full-guards",
      ...CI_BROWSER_SHARDS.map((shard) => shard.channel),
      "ci-performance",
    ];
    const selected = channels.flatMap((name) => getChannel(name).stepIds);
    const frontendExtras = FULL_EXTRA_STEP_IDS.filter((id) =>
      CI_FULL_FRONTEND_EXTRA_STEP_IDS.includes(id),
    );
    for (const id of frontendExtras) {
      expect(
        selected.filter((value) => value === id),
        id,
      ).toHaveLength(1);
      expect(String(getStep(id).ciJob ?? "").length, id).toBeGreaterThan(0);
    }
    expect(selected.filter((id) => id === "coverage")).toHaveLength(1);
    expect(selected).not.toContain("unit-tests");
    const coverage = FULL_EXTRA_STEP_IDS.filter((id) => getStep(id).ciJob === "frontend-guards");
    expect(coverage).toEqual(["coverage"]);
    expect(getChannel("ci-full-guards").stepIds).toContain("coverage");
  });

  it("keeps Windows and Ubuntu strict and gates best-effort macOS", () => {
    const strict = jobs.desktop;
    expect(strict).toBeDefined();
    expect(strict?.name).toBe("Desktop shell (${{ matrix.os }})");
    expect(strict?.strategy?.matrix?.os).toEqual(["ubuntu-22.04", "windows-latest"]);
    expect(strict?.["continue-on-error"]).toBeUndefined();
    expect(normalized(strict?.if)).toBe(
      "needs.changes.outputs.rust == 'true' || needs.changes.outputs.schema == 'true'",
    );
    expect(runText(strict!)).toContain("cargo test --lib");
    expect(runText(strict!)).toContain("npm run tauri build -- --debug --no-bundle");
    const strictStepNames = jobSteps(strict!).map((step) => step.name);
    expect(strictStepNames).toContain("Smoke test the packaged app (Windows)");
    expect(strictStepNames).toContain("Smoke test the packaged app (Linux)");
    expect(strictStepNames).not.toContain("Smoke test the packaged app (macOS)");

    const macos = jobs["desktop-macos"];
    expect(macos).toBeDefined();
    expect(macos?.name).toBe("Desktop shell (macos-latest)");
    expect(macos?.["runs-on"]).toBe("macos-latest");
    expect(macos?.["continue-on-error"]).toBe(true);
    expect(macos?.["timeout-minutes"]).toBeGreaterThan(0);
    expect(needsOf(macos!)).toContain("changes");
    expect(normalized(macos?.if)).toBe(
      "(needs.changes.outputs.rust == 'true' || needs.changes.outputs.schema == 'true') && " +
        "(needs.changes.outputs.schema == 'true' || " +
        "contains(github.event.pull_request.labels.*.name, 'desktop-build') || " +
        "(github.event_name == 'push' && github.ref == 'refs/heads/main'))",
    );
    expect(runText(macos!)).toContain("cargo test --lib");
    expect(runText(macos!)).toContain("npm run tauri build -- --debug --no-bundle");
    expect(jobSteps(macos!).map((step) => step.name)).toContain(
      "Smoke test the packaged app (macOS)",
    );
    expect(runText(macos!)).not.toContain("gridscalr-windows-debug");
  });
});

describe("frontend aggregation rules", () => {
  const skippedJobIds = CI_FRONTEND_JOB_IDS.filter((id) => id !== "frontend-guards");

  function allSuccess(
    ui = "true",
  ): Record<string, { result: string; outputs?: Record<string, string> }> {
    const needs: Record<string, { result: string; outputs?: Record<string, string> }> = {
      changes: { result: "success", outputs: { ui } },
    };
    for (const id of CI_FRONTEND_JOB_IDS) needs[id] = { result: "success" };
    return needs;
  }

  it("passes when every required frontend job succeeded", () => {
    expect(
      frontendAggregateProblems({
        needs: allSuccess(),
        eventName: "pull_request",
        pullRequestDraft: false,
      }),
    ).toEqual([]);
  });

  it("fails for every required job when it fails or is cancelled", () => {
    for (const id of AGGREGATE_REQUIRED_JOB_IDS) {
      for (const result of ["failure", "cancelled"]) {
        const needs = allSuccess();
        needs[id] = { ...needs[id], result };
        expect(
          frontendAggregateProblems({ needs, eventName: "pull_request" }),
          `${id} ${result}`,
        ).toContain(`${id}: ${result}`);
      }
    }
  });

  it("allows skipped shards only for docs-only or draft runs", () => {
    const docsOnly = allSuccess("false");
    docsOnly.changes = { result: "success", outputs: { ui: "false" } };
    for (const id of skippedJobIds) docsOnly[id] = { result: "skipped" };
    expect(
      frontendAggregateProblems({
        needs: docsOnly,
        eventName: "pull_request",
        pullRequestDraft: false,
      }),
    ).toEqual([]);

    const draft = allSuccess();
    for (const id of skippedJobIds) draft[id] = { result: "skipped" };
    expect(
      frontendAggregateProblems({
        needs: draft,
        eventName: "pull_request",
        pullRequestDraft: true,
      }),
    ).toEqual([]);

    const unexpected = allSuccess();
    unexpected["browser-shard-1"] = { result: "skipped" };
    expect(
      frontendAggregateProblems({
        needs: unexpected,
        eventName: "pull_request",
        pullRequestDraft: false,
      }),
    ).toContain("browser-shard-1: skipped without docs-only or draft condition");
    expect(
      frontendAggregateProblems({
        needs: draft,
        eventName: "merge_group",
        pullRequestDraft: false,
      }),
    ).toContain("browser-shard-1: skipped without docs-only or draft condition");
  });

  it("fails closed on unexpected guard skips, missing results and missing needs", () => {
    const guardSkipped = allSuccess();
    guardSkipped["frontend-guards"] = { result: "skipped" };
    expect(frontendAggregateProblems({ needs: guardSkipped })).toContain(
      "frontend-guards: unexpected skip",
    );

    const changesSkipped = allSuccess();
    changesSkipped.changes = { result: "skipped", outputs: { ui: "false" } };
    expect(frontendAggregateProblems({ needs: changesSkipped })).toContain(
      "changes: unexpected skip",
    );

    const missing = allSuccess();
    delete missing["browser-a11y"];
    expect(frontendAggregateProblems({ needs: missing })).toContain("browser-a11y: missing result");

    const noOutput = allSuccess();
    noOutput.changes = { result: "success", outputs: {} };
    expect(frontendAggregateProblems({ needs: noOutput })).toContain("changes: missing ui output");

    expect(frontendAggregateProblems({ needs: null as never })).toEqual(["Missing needs context."]);
  });

  it("fails the CLI closed when NEEDS_JSON is missing and audits a valid payload", () => {
    const missing = spawnSync(
      process.execPath,
      [resolve(root, "scripts/ci-frontend-aggregate.mjs")],
      { encoding: "utf8", env: { ...process.env, NEEDS_JSON: "" } },
    );
    expect(missing.status).toBe(54);
    expect(missing.stderr).toContain("Could not parse NEEDS_JSON");

    const needs = allSuccess();
    const ok = spawnSync(process.execPath, [resolve(root, "scripts/ci-frontend-aggregate.mjs")], {
      encoding: "utf8",
      env: {
        ...process.env,
        NEEDS_JSON: JSON.stringify(needs),
        EVENT_NAME: "pull_request",
        PR_DRAFT: "false",
      },
    });
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain("Frontend checks passed");

    needs["browser-shard-2"] = { result: "failure" };
    const failed = spawnSync(
      process.execPath,
      [resolve(root, "scripts/ci-frontend-aggregate.mjs")],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          NEEDS_JSON: JSON.stringify(needs),
          EVENT_NAME: "pull_request",
          PR_DRAFT: "false",
        },
      },
    );
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("browser-shard-2: failure");
  });
});
