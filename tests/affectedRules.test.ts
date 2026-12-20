import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ALL_AFFECTED_STEP_IDS,
  classifyAffectedFiles,
  normalizeChangedPath,
} from "../scripts/affected-rules.mjs";
import { getStep } from "../scripts/gate-steps.mjs";

function stepIdsFor(files: string[]) {
  return classifyAffectedFiles(files).stepIds;
}

describe("affected file classification", () => {
  it("maps UI changes to the matching browser suites", () => {
    const plan = classifyAffectedFiles(["src/ui/app.ts", "index.html", "src/styles/base.css"]);
    expect(plan.fallback).toBe(false);
    expect(plan.categories).toEqual(["ui"]);
    for (const id of [
      "test-ui",
      "test-tabs",
      "test-import",
      "test-canvas",
      "test-count",
      "test-touch",
      "test-csp",
      "test-a11y",
      "test-touch-targets",
      "test-ui-scale",
      "test-visual",
    ]) {
      expect(plan.stepIds, id).toContain(id);
    }
    expect(plan.stepIds).not.toContain("rust-tests");
    expect(plan.stepIds).not.toContain("test-docs-capture");
  });

  it("maps save, page and source changes to the robustness suite", () => {
    for (const file of [
      "src/io/projectFile/save.ts",
      "src/state/projectPages.ts",
      "src/model/pages.ts",
      "src/features/saveIntegrity/backupController.ts",
      "tests/robustness/saveConflict.test.ts",
      "fixtures/legacy/schema-34.gridscalr",
    ]) {
      const plan = classifyAffectedFiles([file]);
      expect(plan.fallback, file).toBe(false);
      expect(plan.categories, file).toContain("save-page-source");
      expect(plan.stepIds, file).toContain("robustness");
    }
  });

  it("selects the robustness suite for project import model changes, not just ui", () => {
    const plan = classifyAffectedFiles(["src/features/projectImport/model.ts"]);
    expect(plan.fallback).toBe(false);
    expect(plan.categories).toEqual(["save-page-source", "ui"]);
    expect(plan.stepIds).toContain("robustness");
  });

  it("maps Rust changes to cargo format, check and test steps", () => {
    for (const file of [
      "src-tauri/src/commands.rs",
      "src-tauri/Cargo.toml",
      "rust-toolchain.toml",
    ]) {
      const plan = classifyAffectedFiles([file]);
      expect(plan.fallback, file).toBe(false);
      expect(plan.categories, file).toEqual(["rust"]);
      expect(plan.stepIds, file).toEqual(["rust-format", "rust-check", "rust-tests"]);
    }
  });

  it("maps visual and docs-capture changes to the visual and dry-run steps", () => {
    for (const file of [
      "scripts/capture-docs.mjs",
      "scripts/docs-capture-flow.mjs",
      "scripts/visual-regression.mjs",
      "docs/screenshots/hero.png",
      "tests/visual/hero.png",
    ]) {
      const plan = classifyAffectedFiles([file]);
      expect(plan.fallback, file).toBe(false);
      expect(plan.categories, file).toContain("visual-docs-capture");
      expect(plan.stepIds, file).toEqual(["test-visual", "test-docs-capture"]);
    }
  });

  it("falls back conservatively for unknown, global, config and shared files", () => {
    for (const file of [
      "mystery.dat",
      "package.json",
      "vite.config.ts",
      "eslint.config.mjs",
      "rust-commands.json",
      ".github/workflows/ci.yml",
      ".opencode/opencode.json",
      "scripts/new-gate.mjs",
      "security/policy.json",
    ]) {
      const plan = classifyAffectedFiles([file]);
      expect(plan.fallback, file).toBe(true);
      expect(plan.categories, file).toContain("fallback");
      expect(plan.stepIds, file).toEqual([...ALL_AFFECTED_STEP_IDS]);
    }
    for (const id of ["robustness", "test-ui", "test-docs-capture", "rust-tests"]) {
      expect(ALL_AFFECTED_STEP_IDS).toContain(id);
    }
  });

  it("returns no focused suites for docs, site and unit-test-only changes", () => {
    expect(classifyAffectedFiles(["docs/testing.md", "README.md", "site/release.json"])).toEqual({
      files: ["docs/testing.md", "README.md", "site/release.json"],
      categories: [],
      stepIds: [],
      fallback: false,
    });
    expect(stepIdsFor(["tests/foo.test.ts"])).toEqual([]);
    expect(stepIdsFor([])).toEqual([]);
  });

  it("falls back to every focused suite when the diff itself failed", () => {
    const plan = classifyAffectedFiles([], { diffFailed: true });
    expect(plan.fallback).toBe(true);
    expect(plan.stepIds).toEqual([...ALL_AFFECTED_STEP_IDS]);
  });

  it("normalizes separators, leading dots and duplicates, and keeps catalogue order", () => {
    expect(normalizeChangedPath("./src\\ui\\app.ts")).toBe("src/ui/app.ts");
    const plan = classifyAffectedFiles([
      "src-tauri/src/lib.rs",
      "./src-tauri/src/lib.rs",
      "src/state/projectPages.ts",
    ]);
    expect(plan.files).toEqual(["src-tauri/src/lib.rs", "src/state/projectPages.ts"]);
    const expected = plan.stepIds;
    const sorted = [...new Set(expected)].sort(
      (left, right) => ALL_AFFECTED_STEP_IDS.indexOf(left) - ALL_AFFECTED_STEP_IDS.indexOf(right),
    );
    expect(expected).toEqual(sorted);
    for (const id of expected) expect(getStep(id)).toBeTruthy();
  });
});

describe("check:affected CLI", () => {
  const cleanup: string[] = [];
  afterEach(() => {
    while (cleanup.length) rmSync(cleanup.pop()!, { recursive: true, force: true });
  });

  function git(cwd: string, args: string[]) {
    const result = spawnSync("git", args, { cwd, encoding: "utf8" });
    expect(result.status, result.stderr).toBe(0);
    return result.stdout.trim();
  }

  it("diffs against a base ref and includes committed, unstaged and untracked files", () => {
    const repo = mkdtempSync(join(tmpdir(), "gridscalr-affected-git-"));
    cleanup.push(repo);
    git(repo, ["init", "-b", "main"]);
    git(repo, ["config", "user.email", "test@example.invalid"]);
    git(repo, ["config", "user.name", "Test"]);
    mkdirSync(join(repo, "docs"), { recursive: true });
    mkdirSync(join(repo, "src-tauri/src"), { recursive: true });
    writeFileSync(join(repo, "docs/readme.md"), "base\n");
    writeFileSync(join(repo, "src-tauri/src/lib.rs"), "// base\n");
    git(repo, ["add", "."]);
    git(repo, ["commit", "-m", "chore: base"]);
    git(repo, ["checkout", "-b", "feature"]);
    mkdirSync(join(repo, "src/ui"), { recursive: true });
    writeFileSync(join(repo, "src/ui/app.ts"), "export const x = 1;\n");
    git(repo, ["add", "src/ui/app.ts"]);
    git(repo, ["commit", "-m", "feat: ui"]);
    // Unstaged tracked change plus an untracked screenshot.
    writeFileSync(join(repo, "src-tauri/src/lib.rs"), "// changed\n");
    mkdirSync(join(repo, "docs/screenshots"), { recursive: true });
    writeFileSync(join(repo, "docs/screenshots/new.png"), "png");

    const result = spawnSync(
      process.execPath,
      [resolve("scripts/check-affected.mjs"), "--list", "--base", "main"],
      { cwd: repo, encoding: "utf8" },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("Changed files vs main");
    const expected = stepIdsFor([
      "src/ui/app.ts",
      "src-tauri/src/lib.rs",
      "docs/screenshots/new.png",
    ]);
    expect(result.stdout.trim().split("\n").slice(1)).toEqual(expected);
    expect(expected).toContain("test-ui");
    expect(expected).toContain("rust-tests");
    expect(expected).toContain("test-docs-capture");
  });

  it("falls back conservatively outside a git repository", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-affected-nogit-"));
    cleanup.push(directory);
    const result = spawnSync(process.execPath, [resolve("scripts/check-affected.mjs"), "--list"], {
      cwd: directory,
      encoding: "utf8",
      env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() },
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("conservative fallback");
    expect(result.stdout.trim().split("\n")).toEqual([...ALL_AFFECTED_STEP_IDS]);
  });
});
