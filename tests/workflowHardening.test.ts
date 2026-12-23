import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { sharedStepInvocationProblems } from "../scripts/gate-parity.mjs";

interface WorkflowStep {
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
}

interface WorkflowJob {
  name?: string;
  "timeout-minutes"?: number;
  permissions?: Record<string, string>;
  needs?: string | string[];
  if?: string;
  steps?: WorkflowStep[];
  strategy?: { matrix?: { include?: Array<Record<string, string>> } };
}

interface WorkflowDocument {
  name?: string;
  on?: Record<string, unknown>;
  permissions?: Record<string, string>;
  jobs?: Record<string, WorkflowJob>;
}

const root = resolve(__dirname, "..");

function read(path: string) {
  return readFileSync(resolve(root, path), "utf8");
}

function loadWorkflow(file: string): WorkflowDocument {
  return parse(read(`.github/workflows/${file}`)) as WorkflowDocument;
}

const workflowFiles = readdirSync(resolve(root, ".github/workflows"))
  .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
  .sort();

function steps(job: WorkflowJob | undefined): WorkflowStep[] {
  return job?.steps ?? [];
}

function normalizedLower(text: string) {
  return text.toLowerCase().replace(/\s+/g, " ");
}

function executableText(workflowText: string) {
  return workflowText
    .split("\n")
    .map((line) => line.replace(/\s+#.*$/, ""))
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
}

function writes(permissions: Record<string, string> | undefined): string[] {
  return Object.entries(permissions ?? {})
    .filter(([, value]) => String(value).includes("write"))
    .map(([key]) => key);
}

describe("workflow hardening invariants", () => {
  it("caps every job and disables credential persistence on every checkout", () => {
    expect(workflowFiles.length).toBeGreaterThanOrEqual(8);
    for (const file of workflowFiles) {
      const workflow = loadWorkflow(file);
      const jobs = workflow.jobs ?? {};
      expect(Object.keys(jobs).length, `${file}: no jobs`).toBeGreaterThan(0);
      for (const [id, job] of Object.entries(jobs)) {
        expect(job["timeout-minutes"], `${file}:${id} timeout-minutes`).toBeGreaterThan(0);
        for (const step of steps(job)) {
          if (!step.uses?.startsWith("actions/checkout@")) continue;
          expect(
            step.with?.["persist-credentials"],
            `${file}:${id} checkout must set persist-credentials: false`,
          ).toBe(false);
        }
      }
    }
  });

  it("keeps write permissions off the top level and scopes them to the job that needs them", () => {
    for (const file of workflowFiles) {
      const workflow = loadWorkflow(file);
      expect(workflow.permissions, `${file} top-level permissions`).toBeDefined();
      expect(writes(workflow.permissions), `${file} top-level write`).toEqual([]);
      for (const [id, job] of Object.entries(workflow.jobs ?? {})) {
        if (!job.permissions) continue;
        const scope = writes(job.permissions);
        if (file === "release.yml") {
          if (id === "checksums") {
            expect(scope.sort()).toEqual(["artifact-metadata", "attestations", "id-token"].sort());
          } else {
            expect(scope, `${file}:${id} should not write`).toEqual([]);
          }
        } else if (file === "ci.yml") {
          expect(scope, `${file}:${id}`).toEqual([]);
        } else if (file === "codeql.yml") {
          expect(scope, `${file}:${id}`).toEqual(["security-events"]);
        } else if (file === "scorecard.yml") {
          expect(scope.sort(), `${file}:${id}`).toEqual(["id-token", "security-events"]);
        } else if (file === "pages.yml" && id === "deploy") {
          expect(scope.sort(), `${file}:${id}`).toEqual(["id-token", "pages"]);
        } else {
          expect(scope, `${file}:${id}`).toEqual([]);
        }
      }
    }
  });

  it("wires provenance/SBOM attestations and gh verification into the release checksums job", () => {
    const text = read(".github/workflows/release.yml");
    const workflow = loadWorkflow("release.yml");
    const checksums = workflow.jobs?.checksums;
    expect(checksums).toBeDefined();
    const jobSteps = steps(checksums);
    const uses = jobSteps.map((step) => step.uses ?? "");
    expect(uses.some((value) => value.startsWith("anchore/sbom-action@"))).toBe(true);
    expect(uses.filter((value) => value.startsWith("actions/attest@"))).toHaveLength(2);
    const sbomStep = jobSteps.find((step) => step.uses?.startsWith("anchore/sbom-action@"));
    expect(sbomStep?.with?.["output-file"]).toBe("sbom.spdx.json");
    expect(sbomStep?.with?.["upload-release-assets"]).toBe(false);
    const attestSteps = jobSteps.filter((step) => step.uses?.startsWith("actions/attest@"));
    expect(attestSteps.some((step) => step.with?.["sbom-path"] === "sbom.spdx.json")).toBe(true);
    expect(attestSteps.some((step) => step.with?.["sbom-path"] === undefined)).toBe(true);
    for (const step of attestSteps) {
      expect(String(step.with?.["subject-path"] ?? "")).toContain("attestation-subjects/*");
    }
    const verify = jobSteps.find((step) => (step.run ?? "").includes("gh attestation verify"));
    expect(verify?.run).toContain('gh attestation verify "$file"');
    expect(verify?.run).toContain("--predicate-type https://spdx.dev/Document");
    expect(verify?.env?.GH_TOKEN).toBe("${{ github.token }}");
    expect(
      jobSteps.filter((step) => step.uses?.startsWith("actions/upload-artifact@")),
    ).toHaveLength(2);
    expect(jobSteps.some((step) => step.with?.name === "gridscalr-checksums")).toBe(true);
    expect(jobSteps.some((step) => step.with?.name === "gridscalr-sbom")).toBe(true);
    expect(executableText(text)).not.toMatch(/gh release create|git tag|gh release edit/);
  });

  it("routes the release dependency gate through the shared gate catalogue", () => {
    const workflow = loadWorkflow("release.yml");
    const job = workflow.jobs?.dependencies;
    expect(job?.name).toBe("Dependency advisory gate");
    const jobSteps = steps(job);
    expect(
      sharedStepInvocationProblems({
        file: "release.yml",
        stepId: "dependencies",
        runs: jobSteps.map((step) => step.run ?? "").filter(Boolean),
        extraArgs: ["--report-dir", "dependency-reports"],
      }),
    ).toEqual([]);
    const upload = jobSteps.find((step) => step.with?.name === "dependency-audit");
    expect(upload?.if).toBe("always()");
    expect(upload?.with?.path).toBe("dependency-reports/");
    expect(upload?.with?.["if-no-files-found"]).toBe("ignore");
    expect(String(upload?.uses ?? "")).toMatch(/^actions\/upload-artifact@[0-9a-f]{40}$/);
    expect(workflow.jobs?.build?.needs).toBe("dependencies");
  });

  it("adds CodeQL for JS/TS and Rust, dependency review and optional Scorecard", () => {
    const codeql = loadWorkflow("codeql.yml");
    expect(codeql.on).toHaveProperty("push");
    expect(codeql.on).toHaveProperty("pull_request");
    expect(codeql.on).toHaveProperty("schedule");
    const analyze = codeql.jobs?.analyze;
    expect(analyze?.strategy?.matrix?.include).toEqual(
      expect.arrayContaining([
        { language: "javascript-typescript", "build-mode": "none" },
        { language: "rust", "build-mode": "none" },
      ]),
    );
    const codeqlSteps = steps(analyze);
    expect(codeqlSteps.some((step) => step.uses?.startsWith("github/codeql-action/init@"))).toBe(
      true,
    );
    expect(codeqlSteps.some((step) => step.uses?.startsWith("github/codeql-action/analyze@"))).toBe(
      true,
    );
    expect(
      codeqlSteps.some(
        (step) => step.if === "matrix.language == 'rust'" && /rust-toolchain/.test(step.uses ?? ""),
      ),
    ).toBe(true);
    const init = codeqlSteps.find((step) => step.uses?.startsWith("github/codeql-action/init@"));
    expect(init?.with?.["build-mode"]).toBe("${{ matrix.build-mode }}");

    const dependency = loadWorkflow("dependency-review.yml");
    expect(dependency.on).toHaveProperty("pull_request");
    const depJob = dependency.jobs?.["dependency-review"];
    const depStep = steps(depJob).find((step) =>
      step.uses?.startsWith("actions/dependency-review-action@"),
    );
    expect(depStep?.with?.["fail-on-severity"]).toBe("moderate");

    const scorecard = loadWorkflow("scorecard.yml");
    expect(scorecard.on).toHaveProperty("schedule");
    const scorecardSteps = steps(scorecard.jobs?.analysis);
    expect(scorecardSteps.some((step) => step.uses?.startsWith("ossf/scorecard-action@"))).toBe(
      true,
    );
    expect(
      scorecardSteps.some((step) => step.uses?.startsWith("github/codeql-action/upload-sarif@")),
    ).toBe(true);
  });
});

describe("stacked PR, cadence and supply-chain documentation", () => {
  it("documents the stacked PR threshold consistently across workflow surfaces", () => {
    const agents = read("AGENTS.md");
    const prompt = read("docs/plan/conductor-prompt.md");
    const issue = read(".github/ISSUE_TEMPLATE/phase.yml");
    const pr = read(".github/pull_request_template.md");
    for (const [label, text] of [
      ["AGENTS.md", agents],
      ["conductor-prompt.md", prompt],
      ["phase.yml", issue],
      ["pull_request_template.md", pr],
    ] as const) {
      const normalized = normalizedLower(text);
      expect(normalized, label).toMatch(/1\s?500 changed lines/);
      expect(normalized, label).toMatch(/20 files/);
      expect(normalized, label).toMatch(/stack plan/);
      expect(normalized, label).toMatch(/merge queue/);
    }
    expect(prompt).toContain("delta-review");
    expect(prompt).toContain("one fresh worker session per layer");
    expect(pr).toContain("Meta approval is exact head SHA by default");
    expect(pr).toContain("scoped batch approval");
    expect(issue).toContain("excluding pure migrations");
  });

  it("documents the recurring metrics, retro and incident control-group cadence", () => {
    const evals = read("docs/evals/README.md");
    for (const phrase of [
      "Monthly workflow metrics",
      "Epic retro",
      "Incident/revert eval with a clean control group",
      "size-matched clean control",
      "±25 %",
      "lessons land in checks/templates/skills",
      "docs/evals/tasks.json",
      "#638",
      "closed as not planned",
      "not pursued",
      "harness-neutral",
      "no results are fabricated",
      "no telemetry",
      "automatic model/depth change",
    ]) {
      expect(normalizedLower(evals).includes(normalizedLower(phrase)), phrase).toBe(true);
    }
    for (const [label, text] of [
      ["docs/evals/README.md", evals],
      ["docs/evals/report.md", read("docs/evals/report.md")],
      ["docs/testing.md", read("docs/testing.md")],
    ] as const) {
      const normalized = normalizedLower(text);
      expect(normalized, label).toContain("closed as not planned");
      expect(normalized, label).toContain("harness-neutral");
      expect(normalized, label).not.toContain("open follow-up");
      expect(normalized, label).not.toContain("deferred to open issue");
      expect(normalized, label).not.toContain("remain open in #638");
    }
    const report = normalizedLower(read("docs/evals/report.md"));
    expect(report).toContain("owner decision (2026-12-21)");
    expect(report).toContain("effort comparison");
    expect(report).toContain("not pursued");
    expect(report).toContain("no results are fabricated");
    expect(report).toContain("unscheduled reference runbook");
    const retro = read(".opencode/skills/retro/SKILL.md");
    expect(retro).toContain("docs/evals/README.md");
    expect(retro.toLowerCase()).toContain("size-matched clean control");
    const testing = normalizedLower(read("docs/testing.md"));
    expect(testing).toContain("evals/readme.md");
    expect(testing).toContain("recurring monthly");
    expect(testing).toContain("owner decision (2026-12-21)");
  });

  it("documents immutable releases, scanning and human-only supply-chain settings", () => {
    const releasing = read("docs/releasing.md");
    for (const phrase of [
      "Immutable releases",
      "draft",
      "gh attestation verify",
      "https://spdx.dev/Document",
      "CodeQL",
      "dependency-review-action",
      "Secret scanning",
      "Push protection",
      "OpenSSF Scorecard",
    ]) {
      expect(normalizedLower(releasing).includes(normalizedLower(phrase)), phrase).toBe(true);
    }
    const security = read("docs/agent-security.md");
    for (const phrase of [
      "Immutable releases",
      "CodeQL",
      "dependency-review-action",
      "Push protection",
      "Scorecard",
      "protected release environment",
      "human only",
    ]) {
      expect(normalizedLower(security).includes(normalizedLower(phrase)), phrase).toBe(true);
    }
  });
});
