import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  REQUIRED_CATEGORIES,
  loadTaskPack,
  sha256Text,
  taskPackProblems,
  validateRepoTaskPack,
} from "../scripts/eval-pack.mjs";

const ROOT = resolve(__dirname, "..");

describe("evaluation task pack", () => {
  it("validates the committed pack with at least five real tasks and required categories", () => {
    const { pack, problems } = validateRepoTaskPack(ROOT);
    expect(problems).toEqual([]);
    expect(pack.tasks.length).toBeGreaterThanOrEqual(5);
    const categories = new Set(pack.tasks.map((task) => task.category));
    for (const category of REQUIRED_CATEGORIES)
      expect(categories.has(category), category).toBe(true);
    for (const task of pack.tasks) {
      expect(task.prompt.length).toBeGreaterThan(40);
      expect(task.acceptance.length).toBeGreaterThan(20);
      expect(task.runbook.length).toBeGreaterThan(20);
      expect(task.scoring.length).toBeGreaterThan(20);
      expect(task.fixtures.length).toBeGreaterThan(0);
      for (const fixture of task.fixtures) {
        expect(fixture.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(fixture.role.length).toBeGreaterThan(10);
      }
    }
  });

  it("names the six intended task kinds including a clean control", () => {
    const pack = loadTaskPack(ROOT);
    expect(pack.tasks.map((task) => task.id)).toEqual(
      expect.arrayContaining([
        "bugfix-pen-grace",
        "schema-migration-schema34",
        "review-seeded-defects",
        "feature-svg-compat",
        "incident-floor-heating-revert",
        "clean-control",
      ]),
    );
  });

  it("rejects missing categories, missing or mismatched fixtures and secret-shaped content", () => {
    const base = {
      tasks: REQUIRED_CATEGORIES.map((category) => ({
        id: `task-${category}`,
        title: "Task",
        category,
        prompt: "Do the real task carefully.",
        context: "Read AGENTS.md.",
        acceptance: "The oracle passes.",
        fixtures: [{ path: "fixture.txt", sha256: sha256Text("ok"), role: "fixture" }],
        runbook: "Run the task.",
        scoring: "Score it.",
      })),
    };
    expect(taskPackProblems(base, { fileHash: () => sha256Text("ok") })).toEqual([]);
    const missingCategory = structuredClone(base);
    missingCategory.tasks.pop();
    expect(taskPackProblems(missingCategory, { fileHash: () => sha256Text("ok") })).toContain(
      "missing required task category clean-control",
    );
    const badHash = structuredClone(base);
    badHash.tasks[0].fixtures[0].sha256 = "a".repeat(64);
    expect(taskPackProblems(badHash, { fileHash: () => sha256Text("ok") }).join(" ")).toContain(
      "hash mismatch",
    );
    const missingFile = structuredClone(base);
    expect(taskPackProblems(missingFile, { fileHash: () => null }).join(" ")).toContain("missing");
    const secret = structuredClone(base) as typeof base & { extra?: string };
    secret.extra = ["gh", "p_"].join("") + "abc";
    expect(taskPackProblems(secret, { fileHash: () => sha256Text("ok") }).join(" ")).toContain(
      "credential-shaped",
    );
    const privatePath = structuredClone(base);
    privatePath.tasks[0].context = "/home/someone/private/project";
    expect(taskPackProblems(privatePath, { fileHash: () => sha256Text("ok") }).join(" ")).toContain(
      "private absolute path",
    );
  });

  it("runs the offline CLI for validate, show and hash", () => {
    const script = resolve(ROOT, "scripts/eval-pack.mjs");
    const validate = spawnSync(process.execPath, [script, "--validate"], { encoding: "utf8" });
    expect(validate.status, validate.stderr).toBe(0);
    expect(validate.stdout).toContain("Eval pack validated: 6 tasks");
    const show = spawnSync(process.execPath, [script, "--show", "bugfix-pen-grace"], {
      encoding: "utf8",
    });
    expect(show.status, show.stderr).toBe(0);
    expect(show.stdout).toContain("Category: bugfix");
    expect(show.stdout).toContain("Acceptance oracle");
    expect(show.stdout).toContain("Hidden oracle test patch");
    const hash = spawnSync(
      process.execPath,
      [script, "--hash", "docs/evals/fixtures/clean-control.patch"],
      { encoding: "utf8" },
    );
    expect(hash.status, hash.stderr).toBe(0);
    const expected = readFileSync(resolve(ROOT, "docs/evals/fixtures/clean-control.patch"), "utf8");
    expect(hash.stdout.trim()).toBe(
      `docs/evals/fixtures/clean-control.patch ${sha256Text(expected)}`,
    );
  });
});
