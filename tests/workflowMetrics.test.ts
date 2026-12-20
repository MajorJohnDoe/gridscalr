import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LOCAL_ONLY_FIELDS,
  buildMetricsReport,
  classifyRunLane,
  countReverts,
  formatMetricsReport,
  parseVerdictComment,
  percentile,
  summarizePulls,
  summarizeRuns,
  textSize,
} from "../scripts/workflow-metrics.mjs";

const verdictBody = (lines: string) => `<!-- gridscalr-review -->\n${lines}`;

describe("workflow metric parsers", () => {
  it("computes linear-interpolation percentiles and handles empty samples", () => {
    expect(percentile([], 0.5)).toBeNull();
    expect(percentile([10], 0.95)).toBe(10);
    expect(percentile([30, 10, 20], 0.5)).toBe(20);
    expect(percentile([10, 20, 30], 0.95)).toBe(29);
    expect(percentile([5, 15], 0)).toBe(5);
    expect(percentile([5, 15], 1)).toBe(15);
    expect(percentile([5, 15], -1)).toBe(5);
    expect(percentile([5, 15], 2)).toBe(15);
  });

  it("classifies fast and full CI lanes from frontend job steps", () => {
    expect(
      classifyRunLane({
        name: "Frontend tests and build",
        steps: [
          { name: "Run npm run check:versions", conclusion: "success" },
          { name: "Coverage", conclusion: "skipped" },
          { name: "Install Chromium for the browser suites", conclusion: "skipped" },
        ],
      }),
    ).toBe("fast");
    expect(
      classifyRunLane({
        name: "Frontend tests and build",
        steps: [{ name: "Coverage", conclusion: "success" }],
      }),
    ).toBe("full");
    expect(
      classifyRunLane({
        name: "Frontend tests and build",
        steps: [{ name: "Full gate and coverage", conclusion: "success" }],
      }),
    ).toBe("full");
    expect(classifyRunLane(undefined)).toBe("fast");
    expect(classifyRunLane({ name: "Frontend tests and build" })).toBe("fast");
    expect(
      classifyRunLane([
        {
          name: "Frontend guards",
          steps: [
            { name: "Fast gate", conclusion: "success" },
            { name: "Full guards gate and coverage", conclusion: "success" },
          ],
        },
        {
          name: "Frontend tests and build",
          steps: [{ name: "Aggregate frontend results", conclusion: "success" }],
        },
      ]),
    ).toBe("full");
    expect(
      classifyRunLane([
        {
          name: "Frontend guards",
          steps: [{ name: "Fast gate", conclusion: "success" }],
        },
        {
          name: "Frontend accessibility",
          steps: [{ name: "Accessibility browser shard", conclusion: "skipped" }],
        },
      ]),
    ).toBe("fast");
  });

  it("parses verdict comments and counts findings", () => {
    expect(parseVerdictComment("ordinary comment")).toBeNull();
    expect(
      parseVerdictComment(
        verdictBody(
          [
            "Reviewed-commit: abc123",
            "Verdict: pass",
            "Reviewer: code-review skill",
            "Findings: none",
          ].join("\n"),
        ),
      ),
    ).toEqual({
      reviewedCommit: "abc123",
      verdict: "pass",
      openP1P2: null,
      reviewer: "code-review skill",
      findings: "none",
      findingsCount: 0,
    });
    const findings = parseVerdictComment(
      verdictBody(
        [
          "Reviewed-commit: def456",
          "Verdict: PASS-WITH-FINDINGS",
          "Open P1/P2: none",
          "Reviewer: reviewer",
          "Findings: 4 (#628)",
        ].join("\n"),
      ),
    );
    expect(findings).toMatchObject({
      reviewedCommit: "def456",
      verdict: "pass-with-findings",
      openP1P2: "none",
      findingsCount: 4,
    });
  });

  it("counts revert subjects and AGENTS.md size", () => {
    expect(
      countReverts(['Revert "bad change"', "revert: rollback", "feat: keep", "Reverted"]),
    ).toBe(2);
    expect(textSize("a\nb\n")).toEqual({ lines: 2, bytes: 4 });
    expect(textSize("a\nb")).toEqual({ lines: 2, bytes: 3 });
    expect(textSize("")).toEqual({ lines: 0, bytes: 0 });
  });
});

describe("workflow metric aggregation", () => {
  const runs = [
    {
      lane: "fast",
      conclusion: "success",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:10Z",
      headBranch: "feat/a",
    },
    {
      lane: "fast",
      conclusion: "failure",
      createdAt: "2026-01-01T00:01:00Z",
      updatedAt: "2026-01-01T00:01:20Z",
      headBranch: "feat/a",
    },
    {
      lane: "fast",
      conclusion: "cancelled",
      createdAt: "2026-01-01T00:02:00Z",
      updatedAt: "2026-01-01T00:02:30Z",
      headBranch: "chore/other",
    },
    {
      lane: "full",
      conclusion: "success",
      createdAt: "2026-01-01T00:03:00Z",
      updatedAt: "2026-01-01T00:04:40Z",
      headBranch: "feat/b",
    },
    {
      lane: "full",
      conclusion: "success",
      createdAt: "2026-01-01T00:05:00Z",
      updatedAt: "2026-01-01T00:08:20Z",
      headBranch: "feat/b",
    },
  ];

  const pulls = [
    {
      number: 1,
      createdAt: "2026-01-01T00:00:00Z",
      mergedAt: "2026-01-01T10:00:00Z",
      additions: 100,
      deletions: 50,
      changedFiles: 4,
      headRefName: "feat/a",
      reviews: [{ submittedAt: "2026-01-01T01:00:00Z" }],
      comments: [
        {
          createdAt: "2026-01-01T02:00:00Z",
          body: verdictBody("Verdict: pass\nFindings: none"),
        },
      ],
    },
    {
      number: 2,
      createdAt: "2026-01-01T00:00:00Z",
      mergedAt: "2026-01-01T05:00:00Z",
      additions: 300,
      deletions: 100,
      changedFiles: 10,
      headRefName: "feat/b",
      reviews: [],
      comments: [
        {
          createdAt: "2026-01-01T01:00:00Z",
          body: verdictBody("Verdict: pass-with-findings\nFindings: 4 (#628)"),
        },
        {
          createdAt: "2026-01-01T03:00:00Z",
          body: verdictBody("Verdict: pass\nFindings: none"),
        },
      ],
    },
    { number: 3, createdAt: "2026-01-01T00:00:00Z", mergedAt: null, headRefName: "closed" },
  ];

  it("summarizes CI runs per lane with p50/p95 and failure/cancel percentages", () => {
    expect(summarizeRuns(runs)).toEqual({
      total: 5,
      lanes: [
        {
          lane: "fast",
          count: 3,
          success: 1,
          failed: 1,
          cancelled: 1,
          failedPercent: 33.3,
          cancelledPercent: 33.3,
          p50Seconds: 15,
          p95Seconds: 19.5,
        },
        {
          lane: "full",
          count: 2,
          success: 2,
          failed: 0,
          cancelled: 0,
          failedPercent: 0,
          cancelledPercent: 0,
          p50Seconds: 150,
          p95Seconds: 195,
        },
      ],
    });
    expect(summarizeRuns([])).toEqual({ total: 0, lanes: [] });
  });

  it("summarizes PR size, review rounds/findings, review->merge and runs per PR", () => {
    expect(summarizePulls(pulls, runs)).toEqual({
      mergedCount: 2,
      size: {
        medianLines: 275,
        p95Lines: 387.5,
        averageLines: 275,
        averageChangedFiles: 7,
      },
      runsPerMergedPr: { total: 4, average: 2 },
      reviewRounds: { total: 3, averagePerPull: 1.5 },
      findings: {
        total: 4,
        averagePerPull: 2,
        verdicts: { pass: 2, "pass-with-findings": 1, fail: 0, other: 0 },
      },
      reviewToMergeHours: { samples: 2, median: 6.5, p95: 8.8, average: 6.5 },
    });
  });

  it("builds a report with explicit local-only fields when unavailable", () => {
    const report = buildMetricsReport({
      ciRuns: runs,
      pulls,
      commitSubjects: ['Revert "bad"', "feat: keep"],
      agents: { lines: 1200, bytes: 50000 },
    });
    expect(report.reverts).toBe(1);
    expect(report.agents).toEqual({ lines: 1200, bytes: 50000 });
    expect(LOCAL_ONLY_FIELDS).toEqual(["workerContextTokens", "compactions"]);
    for (const field of LOCAL_ONLY_FIELDS) {
      expect(report.localOnly[field]).toMatchObject({
        available: false,
        reason: expect.stringContaining("Local-only"),
      });
    }
    const provided = buildMetricsReport({
      ciRuns: [],
      pulls: [],
      agents: { lines: 1, bytes: 1 },
      localOnly: { workerContextTokens: 42000, compactions: 3 },
    });
    expect(provided.localOnly).toEqual({
      workerContextTokens: { available: true, value: 42000 },
      compactions: { available: true, value: 3 },
    });
    const text = formatMetricsReport(report);
    expect(text).toContain("GridScalr agent workflow metrics");
    expect(text).toContain("fast: 3 runs, p50 15s, p95 19.5s");
    expect(text).toContain("Local-only workerContextTokens: unavailable");
    expect(text).toContain("Reverts: 1");
    expect(text).toContain("AGENTS.md: 1200 lines, 50000 bytes");
  });

  it("prints deterministic JSON from an offline fixture without network or secrets", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-metrics-"));
    try {
      const fixture = join(directory, "fixture.json");
      writeFileSync(
        fixture,
        JSON.stringify({
          ciRuns: runs,
          pulls,
          commitSubjects: ['Revert "bad"', "feat: keep"],
          agents: { lines: 1200, bytes: 50000 },
        }),
      );
      const run = () =>
        spawnSync(
          process.execPath,
          [resolve("scripts/workflow-metrics.mjs"), "--input", fixture, "--json"],
          {
            encoding: "utf8",
            env: { ...process.env, GH_TOKEN: "", GITHUB_TOKEN: "" },
          },
        );
      const first = run();
      const second = run();
      expect(first.status, first.stderr).toBe(0);
      expect(first.stderr).toBe("");
      expect(second.stdout).toBe(first.stdout);
      const parsed = JSON.parse(first.stdout);
      expect(parsed.ci.lanes).toEqual(summarizeRuns(runs).lanes);
      expect(parsed.pulls.findings.total).toBe(4);
      expect(parsed.localOnly.workerContextTokens.available).toBe(false);
      const textRun = spawnSync(
        process.execPath,
        [resolve("scripts/workflow-metrics.mjs"), "--input", fixture],
        { encoding: "utf8" },
      );
      expect(textRun.status).toBe(0);
      expect(textRun.stdout).toContain("Review -> merge: median 6.5 h");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
