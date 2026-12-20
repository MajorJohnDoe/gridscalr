import { spawnSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALL_ZERO_SHA,
  FALLBACK_CLASSES,
  classifyChanges,
  resolveDiffRange,
} from "../scripts/ci-change-classes.mjs";
import { commandFor } from "../scripts/command-resolution.mjs";
import { invokedDirectly } from "../scripts/scriptEntry.mjs";
import { nodeModulesPlan } from "../scripts/worktree-plan.mjs";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CI change classes", () => {
  it("keeps a docs-only change out of the ui and rust lanes", () => {
    expect(
      classifyChanges([
        "docs/testing.md",
        "docs/plan/open-pages-handover.md",
        "README.md",
        "CONTRIBUTING.md",
        "site/release.json",
      ]),
    ).toEqual({ ui: false, rust: false });
  });

  it("classifies frontend, test and build-config changes as ui", () => {
    const files = [
      "src/app/App.ts",
      "tests/localCiTooling.test.ts",
      "public/boot-theme.js",
      "index.html",
      "src/styles/base.css",
      "package.json",
      "package-lock.json",
      "vite.config.ts",
      "tsconfig.json",
      "eslint.config.mjs",
      ".prettierrc.json",
      "file-budgets.json",
      "write-sites.json",
      "scripts/smoke-ui.mjs",
    ];
    for (const file of files) {
      expect(classifyChanges([file]), file).toEqual({ ui: true, rust: false });
    }
  });

  it("classifies Rust, shell and toolchain changes as rust", () => {
    for (const file of [
      "src-tauri/src/lib.rs",
      "src-tauri/Cargo.toml",
      "Cargo.lock",
      "rust-toolchain.toml",
    ]) {
      expect(classifyChanges([file]), file).toEqual({ ui: false, rust: true });
    }
  });

  it("classifies a workflow-only change as both lanes", () => {
    expect(classifyChanges([".github/workflows/ci.yml"])).toEqual({ ui: true, rust: true });
    expect(classifyChanges([".github/dependabot.yml"])).toEqual({ ui: true, rust: false });
  });

  it("runs the browser lane for a fixture-only change", () => {
    expect(classifyChanges(["fixtures/demo-project.gridscalr"])).toEqual({
      ui: true,
      rust: false,
    });
  });

  it("falls back to both lanes when classification cannot run", () => {
    expect(FALLBACK_CLASSES).toEqual({ ui: true, rust: true });
  });

  it("treats a shared config as both lanes and an unknown file as neither", () => {
    expect(classifyChanges(["rust-commands.json"])).toEqual({ ui: true, rust: true });
    expect(classifyChanges(["LICENSE"])).toEqual({ ui: false, rust: false });
    expect(classifyChanges([])).toEqual({ ui: false, rust: false });
  });
});

describe("CI diff range", () => {
  const head = "a".repeat(40);
  const base = "b".repeat(40);

  it("uses the pull-request base and head SHAs", () => {
    expect(
      resolveDiffRange({
        eventName: "pull_request",
        sha: head,
        pullRequest: { base: { sha: base }, head: { sha: head } },
      }),
    ).toEqual({ base, head, allFiles: false });
  });

  it("falls back to every tracked file when a pull request has no SHAs", () => {
    expect(resolveDiffRange({ eventName: "pull_request", sha: head })).toEqual({
      base: null,
      head,
      allFiles: true,
    });
  });

  it("uses the merge-group base and head SHAs", () => {
    expect(
      resolveDiffRange({
        eventName: "merge_group",
        mergeGroup: { base_sha: base, head_sha: head },
      }),
    ).toEqual({ base, head, allFiles: false });
    expect(resolveDiffRange({ eventName: "merge_group", sha: head })).toEqual({
      base: null,
      head,
      allFiles: true,
    });
  });

  it("uses before and sha for a push", () => {
    expect(resolveDiffRange({ eventName: "push", before: base, sha: head })).toEqual({
      base,
      head,
      allFiles: false,
    });
  });

  it("treats an initial push with an all-zero before as the whole tree", () => {
    expect(resolveDiffRange({ eventName: "push", before: ALL_ZERO_SHA, sha: head })).toEqual({
      base: null,
      head,
      allFiles: true,
    });
    expect(resolveDiffRange({ eventName: "push", sha: head }).allFiles).toBe(true);
  });
});

describe("worktree node_modules plan", () => {
  it("installs when the directory is absent", () => {
    expect(nodeModulesPlan(null).action).toBe("install");
  });

  it("replaces a symbolic link", () => {
    expect(nodeModulesPlan({ isSymbolicLink: true, isDirectory: false }).action).toBe(
      "replace-symlink",
    );
  });

  it("never replaces a real directory", () => {
    expect(nodeModulesPlan({ isSymbolicLink: false, isDirectory: true }).action).toBe("keep");
  });

  it("refuses to delete a path that is neither a link nor a directory", () => {
    expect(nodeModulesPlan({ isSymbolicLink: false, isDirectory: false }).action).toBe("refuse");
  });
});

describe("import guards", () => {
  it("recognises a direct invocation and rejects an import", () => {
    const script = resolve("scripts/worktree-setup.mjs");
    const moduleUrl = pathToFileURL(script).href;
    expect(invokedDirectly(moduleUrl, script)).toBe(true);
    expect(invokedDirectly(moduleUrl, resolve("scripts/check-local.mjs"))).toBe(false);
    expect(invokedDirectly(moduleUrl, undefined)).toBe(false);
    expect(invokedDirectly("not-a-file-url", script)).toBe(false);
  });

  it("does not touch the filesystem or spawn when worktree-setup is imported", async () => {
    // Mock the side effects themselves: a regression must not be able to
    // remove a symlinked node_modules or start `npm ci` before the assertion.
    // No static import of worktree-setup exists, so the mocks are in place
    // before its one dynamic import runs.
    const lstat = vi.fn();
    const unlink = vi.fn();
    const rmdir = vi.fn();
    const spawn = vi.fn();
    const nodeModules = resolve("node_modules");
    const before = lstatSync(nodeModules);
    vi.resetModules();
    vi.doMock("node:fs/promises", () => ({ lstat, rmdir, unlink }));
    vi.doMock("node:child_process", () => ({ spawn }));
    try {
      await import("../scripts/worktree-setup.mjs");
      // An unguarded main() awaits lstat before it logs; give it a turn to run.
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
      expect(lstat).not.toHaveBeenCalled();
      expect(unlink).not.toHaveBeenCalled();
      expect(rmdir).not.toHaveBeenCalled();
      expect(spawn).not.toHaveBeenCalled();
      // The real entry is unchanged: the mock never reached the filesystem.
      const after = lstatSync(nodeModules);
      expect(after.isSymbolicLink()).toBe(before.isSymbolicLink());
      expect(after.isDirectory()).toBe(before.isDirectory());
    } finally {
      vi.doUnmock("node:fs/promises");
      vi.doUnmock("node:child_process");
      vi.resetModules();
    }
  });

  it("does not spawn the local gate when check-local is imported", async () => {
    const spawn = vi.fn();
    vi.resetModules();
    vi.doMock("node:child_process", () => ({ spawn }));
    try {
      await import("../scripts/check-local.mjs");
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
      expect(spawn).not.toHaveBeenCalled();
    } finally {
      vi.doUnmock("node:child_process");
      vi.resetModules();
    }
  });
});

describe("shared command resolution", () => {
  it("adds .cmd only to npm, npx and node_modules/.bin shims", () => {
    expect(commandFor("npm", "win32")).toBe("npm.cmd");
    expect(commandFor("npx", "win32")).toBe("npx.cmd");
    expect(commandFor("C:\\repo\\node_modules\\.bin\\tsc", "win32")).toBe(
      "C:\\repo\\node_modules\\.bin\\tsc.cmd",
    );
    expect(commandFor("C:/repo/node_modules/.bin/tsc", "win32")).toBe(
      "C:/repo/node_modules/.bin/tsc.cmd",
    );
    expect(commandFor("npm.cmd", "win32")).toBe("npm.cmd");
    expect(commandFor("cargo", "win32")).toBe("cargo");
  });

  it("leaves commands untouched on other platforms", () => {
    expect(commandFor("npm", "linux")).toBe("npm");
    expect(commandFor("npx", "linux")).toBe("npx");
    expect(commandFor("cargo", "linux")).toBe("cargo");
    expect(commandFor("/repo/node_modules/.bin/tsc", "linux")).toBe("/repo/node_modules/.bin/tsc");
  });
});

describe("change-classification output", () => {
  it("writes the classes to GITHUB_OUTPUT and exits 0", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-ci-output-"));
    const output = join(directory, "output.txt");
    try {
      const result = spawnSync(process.execPath, [resolve("scripts/ci-change-classes.mjs")], {
        cwd: resolve("."),
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          GITHUB_EVENT_PATH: join(directory, "missing-event.json"),
          GITHUB_SHA: "abc",
          GITHUB_OUTPUT: output,
        },
        encoding: "utf8",
      });
      expect(result.status).toBe(0);
      // A missing event file falls back to every tracked file, which lives in
      // both `src` and `src-tauri`, so both lanes run.
      expect(readFileSync(output, "utf8")).toBe("ui=true\nrust=true\n");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("falls back to both lanes and exits 0 when classification fails", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-ci-fallback-"));
    const output = join(directory, "output.txt");
    try {
      const result = spawnSync(process.execPath, [resolve("scripts/ci-change-classes.mjs")], {
        // Outside any repository, so `git ls-files` fails and the script must
        // fall back instead of skipping a lane.
        cwd: directory,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          GITHUB_EVENT_PATH: join(directory, "missing-event.json"),
          GITHUB_SHA: "abc",
          GITHUB_OUTPUT: output,
          GIT_CEILING_DIRECTORIES: tmpdir(),
        },
        encoding: "utf8",
      });
      expect(result.status).toBe(0);
      expect(result.stderr).toContain("Could not classify changed files");
      expect(readFileSync(output, "utf8")).toBe("ui=true\nrust=true\n");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("fails the changes job when GITHUB_OUTPUT cannot be written", () => {
    const directory = mkdtempSync(join(tmpdir(), "gridscalr-ci-output-"));
    try {
      const result = spawnSync(process.execPath, [resolve("scripts/ci-change-classes.mjs")], {
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          GITHUB_EVENT_PATH: join(directory, "missing-event.json"),
          GITHUB_SHA: "abc",
          GITHUB_OUTPUT: directory,
        },
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Could not write GITHUB_OUTPUT");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
