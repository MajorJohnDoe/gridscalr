import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  REVIEW_MARKER,
  evaluateReviewComments,
  parseReviewComment,
  reviewEnforceEnabled,
  verdictExitCode,
} from "../scripts/review-verdict.mjs";

const HEAD = "a".repeat(40);
const OLD = "b".repeat(40);

function body(overrides: Record<string, string> = {}) {
  const fields = {
    "Reviewed-commit": HEAD,
    Verdict: "pass",
    "Open P1/P2": "none",
    Reviewer: "code-review skill",
    Findings: "none",
    ...overrides,
  };
  return [
    REVIEW_MARKER,
    ...Object.entries(fields)
      .filter(([, value]) => value !== "")
      .map(([key, value]) => `${key}: ${value}`),
  ].join("\n");
}

function comment(text: string, overrides: Record<string, unknown> = {}) {
  return { id: 1, created_at: "2026-12-20T12:00:00Z", body: text, ...overrides };
}

describe("review verdict comment parser", () => {
  it("reads the marker and fields case-insensitively by label", () => {
    expect(parseReviewComment(comment(body()))).toMatchObject({
      reviewedCommit: HEAD,
      verdict: "pass",
      openP12: "none",
      reviewer: "code-review skill",
      findings: "none",
    });
    expect(
      parseReviewComment(comment(body({ Verdict: "PASS-WITH-FINDINGS", "Open P1/P2": "NONE" }))),
    ).toMatchObject({ verdict: "pass-with-findings", openP12: "NONE" });
  });

  it("ignores comments without the review marker", () => {
    expect(parseReviewComment(comment("Reviewed-commit: ..."))).toBeNull();
    expect(parseReviewComment({ body: null })).toBeNull();
    expect(parseReviewComment(null)).toBeNull();
  });
});

describe("review verdict evaluation", () => {
  it("passes a recorded pass or pass-with-findings on the exact head", () => {
    expect(evaluateReviewComments([comment(body())], HEAD)).toMatchObject({
      ok: true,
      verdict: "pass",
    });
    expect(
      evaluateReviewComments([comment(body({ Verdict: "pass-with-findings" }))], HEAD),
    ).toMatchObject({ ok: true, verdict: "pass-with-findings" });
    expect(
      evaluateReviewComments([comment(body({ "Reviewed-commit": HEAD.toUpperCase() }))], HEAD).ok,
    ).toBe(true);
  });

  it("fails when no review comment exists", () => {
    const result = evaluateReviewComments([], HEAD);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("No");
  });

  it("fails a stale review, a malformed SHA and a wrong SHA", () => {
    const stale = evaluateReviewComments([comment(body({ "Reviewed-commit": OLD }))], HEAD);
    expect(stale.ok).toBe(false);
    expect(stale.reason).toContain("stale");
    expect(evaluateReviewComments([comment(body({ "Reviewed-commit": "abc1234" }))], HEAD).ok).toBe(
      false,
    );
    expect(evaluateReviewComments([comment(body({ "Reviewed-commit": "" }))], HEAD).ok).toBe(false);
  });

  it("fails a fail verdict and an invalid or missing verdict", () => {
    expect(evaluateReviewComments([comment(body({ Verdict: "fail" }))], HEAD).ok).toBe(false);
    expect(evaluateReviewComments([comment(body({ Verdict: "" }))], HEAD).ok).toBe(false);
    expect(evaluateReviewComments([comment(body({ Verdict: "looks fine" }))], HEAD).ok).toBe(false);
  });

  it("fails when open P1/P2 findings are not explicitly none", () => {
    expect(
      evaluateReviewComments([comment(body({ "Open P1/P2": "2 open (P1, P2)" }))], HEAD).ok,
    ).toBe(false);
    expect(evaluateReviewComments([comment(body({ "Open P1/P2": "" }))], HEAD).ok).toBe(false);
  });

  it("uses the latest review comment by timestamp and id", () => {
    const pass = comment(body(), { id: 1, created_at: "2026-12-20T12:00:00Z" });
    const laterFail = comment(body({ Verdict: "fail" }), {
      id: 2,
      created_at: "2026-12-20T12:05:00Z",
    });
    expect(evaluateReviewComments([pass, laterFail], HEAD).ok).toBe(false);
    const laterPass = comment(body(), { id: 3, created_at: "2026-12-20T12:06:00Z" });
    expect(evaluateReviewComments([pass, laterFail, laterPass], HEAD).ok).toBe(true);
    expect(evaluateReviewComments([laterFail, pass], HEAD).ok).toBe(false);
  });
});

describe("review verdict enforcement mode", () => {
  it("exits 0 on a failed verdict in observe mode and 1 in enforce mode", () => {
    expect(verdictExitCode({ ok: true }, false)).toBe(0);
    expect(verdictExitCode({ ok: true }, true)).toBe(0);
    expect(verdictExitCode({ ok: false }, false)).toBe(0);
    expect(verdictExitCode({ ok: false }, true)).toBe(1);
    expect(reviewEnforceEnabled("true")).toBe(true);
    expect(reviewEnforceEnabled("false")).toBe(false);
    expect(reviewEnforceEnabled(undefined)).toBe(false);
  });

  it("wires the job into CI on pull requests and merge groups", () => {
    const workflow = readFileSync(resolve(".github/workflows/ci.yml"), "utf8");
    expect(workflow).toContain("merge_group:");
    expect(workflow).toContain("  review-verdict:");
    expect(workflow).toContain("name: Review verdict");
    expect(workflow).toContain("REVIEW_VERDICT_ENFORCE: ${{ vars.REVIEW_VERDICT_ENFORCE }}");
    expect(workflow).toContain("scripts/review-verdict.mjs");
  });
});
