import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EVIDENCE_MARKER,
  evaluateVerificationEvidence,
  evidenceExitCode,
  parseVerificationEvidence,
  verificationEvidenceMode,
} from "../scripts/verification-evidence.mjs";

const ROOT = resolve(__dirname, "..");

function evidence(lines: string[]) {
  return lines.join("\n");
}

describe("verification evidence parser", () => {
  it("accepts complete entries with a path, sha256 or explicit none", () => {
    const result = evaluateVerificationEvidence(
      evidence([
        "## Verification evidence",
        `- command: npm run check:local | exit: 0 | artifact: none`,
        "- command: npm run test:ui | exit: 0 | artifact: visual-regression-failures/actual.png",
        `- command: npm run check:full | exit: 0 | artifact: sha256:${"a".repeat(64)}`,
      ]),
    );
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
    expect(result.entries).toHaveLength(3);
    expect(result.entries[0]).toMatchObject({
      command: "npm run check:local",
      exitCode: 0,
      artifact: "none",
    });
    expect(result.entries[2].artifact).toBe(`sha256:${"a".repeat(64)}`);
  });

  it("ignores the template's commented example and a marker-only body is missing evidence", () => {
    const template = readFileSync(resolve(ROOT, ".github/pull_request_template.md"), "utf8");
    expect(template).toContain(EVIDENCE_MARKER);
    const result = evaluateVerificationEvidence(
      `${EVIDENCE_MARKER}\n<!--\n- command: x | exit: 0 | artifact: none\n-->`,
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toMatch(/No verification evidence/);
  });

  it("fails missing, malformed, placeholder and non-numeric entries", () => {
    expect(evaluateVerificationEvidence("").ok).toBe(false);
    expect(evaluateVerificationEvidence("Closes #1\nRisk: Small").ok).toBe(false);
    const malformed = parseVerificationEvidence(
      evidence([
        "- command: npm run check:local | exit: ok | artifact: none",
        "- command: npm run test:ui | exit: 0 | artifact: <path>",
        "- command: npm run check:full | exit: 0 | artifact: sha256:abc",
        "- command: npm run test:canvas",
        "- command: npm run test:visual | exit: 0 | artifact: ",
      ]),
    );
    expect(malformed.entries).toHaveLength(0);
    expect(malformed.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining("exit code must be a non-negative integer"),
        expect.stringContaining("placeholder"),
        expect.stringContaining("sha256"),
        expect.stringContaining("expected"),
      ]),
    );
  });

  it("accepts evidence from a commit message with or without the marker", () => {
    const body = evidence([
      "fix: tighten example flow",
      "",
      "- command: npm run test:canvas | exit: 0 | artifact: none",
    ]);
    expect(evaluateVerificationEvidence(body).ok).toBe(true);
    expect(evaluateVerificationEvidence(`${EVIDENCE_MARKER}\n${body}`).ok).toBe(true);
  });
});

describe("verification evidence mode and CLI", () => {
  it("defaults to observe, supports off/enforce and fails closed only in enforce", () => {
    expect(verificationEvidenceMode(undefined)).toBe("observe");
    expect(verificationEvidenceMode("")).toBe("observe");
    expect(verificationEvidenceMode("off")).toBe("off");
    expect(verificationEvidenceMode(" ENFORCE ")).toBe("enforce");
    expect(verificationEvidenceMode("unknown")).toBe("observe");
    const failed = evaluateVerificationEvidence("");
    expect(evidenceExitCode(failed, "off")).toBe(0);
    expect(evidenceExitCode(failed, "observe")).toBe(0);
    expect(evidenceExitCode(failed, "enforce")).toBe(1);
    expect(evidenceExitCode({ ok: true }, "enforce")).toBe(0);
  });

  it("runs the CLI off, in observe and in enforce mode against a text file", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-evidence-"));
    const missing = join(directory, "missing.md");
    const complete = join(directory, "complete.md");
    writeFileSync(missing, "no evidence here\n");
    writeFileSync(complete, "- command: npm run check:local | exit: 0 | artifact: none\n");
    const script = resolve(ROOT, "scripts/verification-evidence.mjs");
    const run = (env: Record<string, string>, file: string) =>
      spawnSync(process.execPath, [script, "--text-file", file], {
        encoding: "utf8",
        env: { ...process.env, ...env },
      });
    expect(run({ VERIFICATION_EVIDENCE_MODE: "off" }, missing).status).toBe(0);
    const observe = run({}, missing);
    expect(observe.status).toBe(0);
    expect(observe.stdout).toContain("observe mode");
    const enforce = run({ VERIFICATION_EVIDENCE_MODE: "enforce" }, missing);
    expect(enforce.status).toBe(1);
    expect(enforce.stdout).toContain("FAIL");
    expect(run({ VERIFICATION_EVIDENCE_MODE: "enforce" }, complete).status).toBe(0);
  });

  it("has a PR template evidence field and CI wiring that loads from the base commit", () => {
    const template = readFileSync(resolve(ROOT, ".github/pull_request_template.md"), "utf8");
    expect(template).toContain("Verification evidence");
    expect(template).toContain("- command:");
    const workflow = readFileSync(resolve(ROOT, ".github/workflows/ci.yml"), "utf8");
    expect(workflow).toContain("  verification-evidence:");
    expect(workflow).toContain("name: Verification evidence");
    expect(workflow).toContain(
      "VERIFICATION_EVIDENCE_MODE: ${{ vars.VERIFICATION_EVIDENCE_MODE }}",
    );
    expect(workflow).toContain('git cat-file -e "$BASE_SHA:scripts/verification-evidence.mjs"');
    expect(workflow).toContain('git show "$BASE_SHA:scripts/verification-evidence.mjs"');
    expect(workflow).toContain('node "$RUNNER_TEMP/verification-evidence.mjs"');
    expect(workflow).not.toMatch(/node scripts\/verification-evidence\.mjs/);
  });
});
