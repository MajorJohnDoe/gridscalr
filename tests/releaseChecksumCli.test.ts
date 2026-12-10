import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");
const VERSION = "1.2.3";
const WINDOWS = [
  "gridscalr.exe",
  `GridScalr_${VERSION}_x64-setup.exe`,
  `GridScalr_${VERSION}_x64_en-US.msi`,
];
const MACOS = [`GridScalr_${VERSION}_universal.dmg`, `GridScalr_${VERSION}_universal.app.zip`];

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * Builds a synthetic downloaded-artifact tree plus a merged checksum file that
 * honestly covers it, then runs the real verifier CLI against both.
 */
function fixture(names: string[]) {
  const directory = mkdtempSync(join(tmpdir(), "gridscalr-checksums-"));
  directories.push(directory);
  const artifacts = join(directory, "artifacts", "gridscalr-windows");
  mkdirSync(artifacts, { recursive: true });
  const lines: string[] = [];
  for (const name of names) {
    const content = `fake bytes for ${name}\n`;
    writeFileSync(join(artifacts, name), content);
    lines.push(`${sha256(content)}  ${name}`);
  }
  const sums = join(directory, "SHA256SUMS.txt");
  writeFileSync(sums, `${lines.join("\n")}\n`);
  const pkg = join(directory, "package.json");
  writeFileSync(pkg, JSON.stringify({ version: VERSION }));
  const summary = join(directory, "summary.md");
  writeFileSync(summary, "");
  return { directory, artifacts: join(directory, "artifacts"), sums, pkg, summary };
}

function runVerifier(f: ReturnType<typeof fixture>) {
  return spawnSync(
    process.execPath,
    [
      join(root, "scripts", "verify-release-checksums.mjs"),
      "--sums",
      f.sums,
      "--artifacts",
      f.artifacts,
      "--package",
      f.pkg,
    ],
    { encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: f.summary } },
  );
}

describe("verify-release-checksums CLI", () => {
  it("verifies and warns when Windows is present but macOS and Linux are missing", () => {
    const f = fixture(WINDOWS);
    const result = runVerifier(f);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("::warning::macOS is best-effort");
    expect(result.stdout).toContain("::warning::Linux is best-effort");
    expect(result.stdout).toContain("Merged SHA256SUMS.txt verified: 3 artifacts from Windows");
    expect(result.stdout).toContain("Not published (best-effort): macOS, Linux");
    const summary = readFileSync(f.summary, "utf8");
    expect(summary).toContain("| macOS | best-effort | no — not produced |");
    expect(summary).toContain("| Windows | mandatory | yes |");
  });

  it("fails when the mandatory Windows artifacts are missing", () => {
    const f = fixture(MACOS);
    const result = runVerifier(f);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Windows is the mandatory release platform");
    expect(result.stdout).not.toContain("verified");
  });

  it("verifies without warnings when every platform is present", () => {
    const linux = [`GridScalr_${VERSION}_amd64.AppImage`, `gridscalr_${VERSION}_amd64.tar.gz`];
    const f = fixture([...WINDOWS, ...MACOS, ...linux]);
    const result = runVerifier(f);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain("::warning::");
    expect(result.stdout).toContain("7 artifacts from Windows, macOS, Linux");
  });
});
