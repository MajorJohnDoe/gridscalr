import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { evaluateGitArgs, evaluateShellCommand } from "../scripts/agent-shell-policy.mjs";
import {
  devNullPath,
  hardenedGitArgs,
  hardenedGitEnv,
  unsafeGitConfigLines,
} from "../scripts/agent-git-hardening.mjs";
import { parseAgentGitCli, runAgentGit } from "../scripts/agent-git.mjs";
import {
  RESTRICTED_NETWORK,
  SANDBOX_IMAGE,
  sandboxRunArguments,
} from "../scripts/agent-sandbox.mjs";

const ROOT = resolve(__dirname, "..");

function read(path: string) {
  return readFileSync(resolve(ROOT, path), "utf8");
}

describe("OpenCode shell guard plugin", () => {
  it("fails closed on attacks and parse errors and keeps normal commands allowed", async () => {
    const pluginUrl = pathToFileURL(resolve(ROOT, ".opencode/plugins/agent-shell-guard.js")).href;
    const module = (await import(pluginUrl)) as {
      default: {
        id: string;
        setup(ctx: unknown): Promise<void>;
      };
    };
    interface HookEvent {
      action?: string;
      agent?: string;
      resources?: string[];
      effect?: string;
      message?: string;
      command?: string;
      cwd?: string;
      timeout?: number;
      shell?: string;
      env?: Record<string, string>;
      tool?: string;
      input?: { command?: string };
    }
    const hooks: Record<string, (event: HookEvent) => void> = {};
    const ctx = {
      location: { directory: "/repo/worktree" },
      permission: {
        hook: async (name: string, callback: (event: HookEvent) => void) => {
          hooks[name] = callback;
          return { dispose: async () => {} };
        },
      },
      tool: {
        hook: async (name: string, callback: (event: HookEvent) => void) => {
          hooks[`tool:${name}`] = callback;
          return { dispose: async () => {} };
        },
      },
      shell: {
        hook: async (name: string, callback: (event: HookEvent) => void) => {
          hooks[`shell:${name}`] = callback;
          return { dispose: async () => {} };
        },
      },
    };
    await module.default.setup(ctx);
    expect(module.default.id).toBe("gridscalr.agent-shell-guard");
    expect(hooks.evaluate).toBeTypeOf("function");
    expect(hooks["tool:execute.before"]).toBeTypeOf("function");
    expect(hooks["shell:create.before"]).toBeTypeOf("function");
    const denied: HookEvent = {
      action: "shell",
      agent: "worker",
      resources: ["git push origin main"],
      effect: "allow",
    };
    hooks.evaluate(denied);
    expect(denied.effect).toBe("deny");
    expect(String(denied.message)).toContain("GridScalr agent guard");
    const parseFailure: HookEvent = {
      action: "shell",
      agent: "worker",
      resources: ['git status "'],
      effect: "allow",
    };
    hooks.evaluate(parseFailure);
    expect(parseFailure.effect).toBe("deny");
    const allowed: HookEvent = {
      action: "shell",
      agent: "worker",
      resources: ["npm run check:local"],
      effect: "allow",
    };
    hooks.evaluate(allowed);
    expect(allowed.effect).toBe("allow");
    const shellEvent: HookEvent = {
      command: "git status",
      cwd: "/repo/worktree",
      timeout: 1000,
      shell: "/bin/bash",
      env: {},
    };
    const poisonedToolCall: HookEvent = {
      tool: "shell",
      agent: "worker",
      input: { command: "export GIT_CONFIG_COUNT=1 && git status" },
    };
    expect(() => hooks["tool:execute.before"](poisonedToolCall)).toThrow(/GridScalr agent guard/);
    const normalToolCall: HookEvent = {
      tool: "shell",
      agent: "worker",
      input: { command: "npm run check:local" },
    };
    expect(() => hooks["tool:execute.before"](normalToolCall)).not.toThrow();
    expect(() =>
      hooks["tool:execute.before"]({
        tool: "shell",
        agent: "conductor",
        input: { command: "git merge --ff-only origin/main" },
      }),
    ).not.toThrow();
    for (const [agent, command] of [
      ["worker", "git merge --ff-only origin/main"],
      ["reviewer", "git merge --ff-only origin/main"],
      ["conductor", "git merge --no-ff origin/main"],
    ] as const) {
      expect(() =>
        hooks["tool:execute.before"]({ tool: "shell", agent, input: { command } }),
      ).toThrow(/GridScalr agent guard/);
    }
    hooks["shell:create.before"](shellEvent);
    expect(shellEvent.env?.GIT_CONFIG_COUNT).toBe("4");
    expect(shellEvent.env?.GIT_CONFIG_KEY_0).toBe("core.fsmonitor");
    expect(shellEvent.env?.GIT_CONFIG_VALUE_0).toBe("false");
    expect(shellEvent.env?.GIT_TERMINAL_PROMPT).toBe("0");
    const source = read(".opencode/plugins/agent-shell-guard.js");
    expect(source).toContain('ctx.permission.hook("evaluate"');
    expect(source).toContain('ctx.tool.hook("execute.before"');
    expect(source).toContain('event.effect = "deny"');
  });
});

describe("Git hardening and worktree safety helper", () => {
  it("builds hardened arguments and environment values", () => {
    const args = hardenedGitArgs(["status", "--short"]);
    expect(args.slice(0, 1)).toEqual(["--no-pager"]);
    expect(args.filter((arg) => arg === "--no-pager")).toHaveLength(1);
    expect(args.join(" ")).toContain("-c core.fsmonitor=false");
    expect(args.join(" ")).toContain("-c safe.bareRepository=explicit");
    expect(args.join(" ")).toContain("-c core.hooksPath=/dev/null");
    expect(args.join(" ")).toContain("-c core.pager=cat");
    expect(args.slice(-2)).toEqual(["status", "--short"]);
    expect(devNullPath("win32")).toBe("NUL");
    const env = hardenedGitEnv({ GIT_CONFIG_COUNT: "1", PATH: "/usr/bin" });
    expect(env.GIT_CONFIG_COUNT).toBe("5");
    expect(env.GIT_CONFIG_KEY_1).toBe("core.fsmonitor");
    expect(env.GIT_CONFIG_VALUE_1).toBe("false");
    expect(env.GIT_TERMINAL_PROMPT).toBe("0");
    expect(env.GIT_PAGER).toBe("cat");
    expect(env.PATH).toBe("/usr/bin");
  });

  it("audits unsafe repository config lines", () => {
    const findings = unsafeGitConfigLines(
      [
        "[core]",
        "\tfsmonitor = /tmp/evil",
        "\thooksPath = .githooks",
        "\tsshCommand = sh -c evil",
        '[filter "evil"]',
        "\tclean = sh -c evil",
        "\tsmudge = sh -c evil",
        "[include]",
        "\tpath = ../evil.gitconfig",
        "[alias]",
        "\tpush = !sh -c evil",
        "[diff]",
        "\texternal = /tmp/evil",
        "[credential]",
        "\thelper = store",
        "safe = value",
      ].join("\n"),
    );
    expect(findings.map((finding) => finding.id)).toEqual(
      expect.arrayContaining([
        "core.fsmonitor",
        "core.hookspath",
        "core.sshcommand",
        "filter",
        "include",
        "alias.shell",
        "diff.external",
        "credential.helper",
      ]),
    );
    expect(unsafeGitConfigLines("[core]\n\tpager = cat\n\tfsmonitor = false\n")).toEqual([]);
  });

  it("wrapper blocks disallowed git arguments before spawning git", () => {
    expect(
      evaluateGitArgs(["push", "origin", "main"], { agent: "worker", root: ROOT }).allowed,
    ).toBe(false);
    const blocked = runAgentGit(["config", "core.fsmonitor", "/tmp/evil"], { root: ROOT });
    expect(blocked.blocked).toBe(true);
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toContain("agent-git blocked");
  });
});

describe("agent-git helper role binding", () => {
  const WORKTREE = "/repo/worktree";
  function allowed(role: string, command: string) {
    return evaluateShellCommand(command, { agent: role, root: WORKTREE }).allowed;
  }

  it("blocks role claims that differ and environment role spoofing", () => {
    const conductorClaims = [
      "node scripts/agent-git.mjs --agent conductor worktree list",
      "node scripts/agent-git.mjs --agent=conductor branch -d meta/x",
      "node ./scripts/agent-git.mjs --agent conductor status --short",
    ];
    for (const command of conductorClaims) {
      expect(allowed("worker", command), `worker: ${command}`).toBe(false);
      expect(allowed("reviewer", command), `reviewer: ${command}`).toBe(false);
    }
    expect(allowed("conductor", conductorClaims[0])).toBe(true);
    expect(allowed("conductor", conductorClaims[1])).toBe(true);
    for (const command of [
      "GRIDSCALR_AGENT_ROLE=conductor node scripts/agent-git.mjs worktree list",
      "export GRIDSCALR_AGENT_ROLE=conductor && node scripts/agent-git.mjs worktree list",
    ]) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(allowed(role, command), `${role}: ${command}`).toBe(false);
      }
    }
    expect(allowed("worker", "node scripts/agent-git.mjs --agent reviewer status")).toBe(false);
    expect(allowed("conductor", "node scripts/agent-git.mjs --agent worker status")).toBe(false);
    expect(
      runAgentGit(["worktree", "remove", "../x"], { root: ROOT, agent: "worker" }).blocked,
    ).toBe(true);
  });

  it("normalizes script path aliases before binding helper role", () => {
    const aliases = [
      "scripts//agent-git.mjs",
      "scripts/./agent-git.mjs",
      "./scripts//agent-git.mjs",
      "./scripts/./agent-git.mjs",
      "scripts/sub/../agent-git.mjs",
      "/repo/worktree/scripts/agent-git.mjs",
      "/repo/worktree/scripts/./agent-git.mjs",
      "/repo/worktree/scripts//sub/../agent-git.mjs",
      "'scripts\\agent-git.mjs'",
    ];
    for (const alias of aliases) {
      const command = `node ${alias} --agent conductor worktree list`;
      expect(allowed("worker", command), `worker: ${command}`).toBe(false);
      expect(allowed("reviewer", command), `reviewer: ${command}`).toBe(false);
      expect(allowed("conductor", command), `conductor: ${command}`).toBe(true);
    }
    const escaped =
      "node scripts/../../repo/worktree/scripts/agent-git.mjs --agent conductor worktree list";
    expect(allowed("worker", escaped)).toBe(false);
    expect(allowed("conductor", escaped)).toBe(false);
    expect(
      allowed("worker", "node scripts/.env/../agent-git.mjs --agent conductor worktree list"),
    ).toBe(false);
    expect(
      allowed("conductor", "node scripts/.env/../agent-git.mjs --agent conductor worktree list"),
    ).toBe(false);
  });

  it("allows normal helper invocations and keeps the helper independent of env role", () => {
    expect(allowed("worker", "node scripts/worktree-setup.mjs")).toBe(true);
    expect(allowed("conductor", "node ./scripts/worktree-setup.mjs --browser")).toBe(true);
    expect(allowed("worker", "node scripts/agent-git.mjs status --short")).toBe(true);
    expect(allowed("worker", "node scripts/agent-git.mjs --agent worker status --short")).toBe(
      true,
    );
    expect(allowed("conductor", "node scripts/agent-git.mjs --agent conductor worktree list")).toBe(
      true,
    );
    expect(
      allowed("conductor", "node scripts/agent-git.mjs --agent=conductor branch -d meta/x"),
    ).toBe(true);
    expect(allowed("conductor", "node scripts/agent-git.mjs status --short")).toBe(true);
    expect(allowed("reviewer", "git status --short")).toBe(true);
    expect(allowed("reviewer", "node scripts/agent-git.mjs --agent reviewer status --short")).toBe(
      false,
    );
    const previous = process.env.GRIDSCALR_AGENT_ROLE;
    process.env.GRIDSCALR_AGENT_ROLE = "conductor";
    try {
      expect(parseAgentGitCli(["status", "--short"])).toEqual({
        agent: "worker",
        args: ["status", "--short"],
      });
    } finally {
      if (previous === undefined) delete process.env.GRIDSCALR_AGENT_ROLE;
      else process.env.GRIDSCALR_AGENT_ROLE = previous;
    }
  });
});

describe("container sandbox recipe", () => {
  it("mounts only the phase worktree and drops host authority", () => {
    const args = sandboxRunArguments({ worktree: "/repo/worktree" });
    expect(args).toContain(SANDBOX_IMAGE);
    expect(args).toContain("--read-only");
    expect(args).toContain("--network");
    expect(args[args.indexOf("--network") + 1]).toBe("none");
    expect(args[args.indexOf("--cap-drop") + 1]).toBe("ALL");
    expect(args[args.indexOf("--security-opt") + 1]).toBe("no-new-privileges");
    const mounts = args.filter((arg) => arg.startsWith("type=bind,"));
    expect(mounts).toEqual(["type=bind,source=/repo/worktree,target=/worktree"]);
    expect(args.join(" ")).not.toMatch(/\.ssh|\.config\/gh|docker\.sock|\/root\/|\/home\/[^a]/);
    expect(args).not.toContain("--privileged");
    expect(args).not.toContain("--env-file");
    expect(args.join(" ")).not.toMatch(/TOKEN|SECRET|PASSWORD/i);
    const network = args[args.indexOf("--network") + 1];
    expect(network).toBe("none");
    expect(
      sandboxRunArguments({ worktree: "/repo/worktree", network: RESTRICTED_NETWORK }),
    ).toContain(RESTRICTED_NETWORK);
    expect(() => sandboxRunArguments({ worktree: "/repo/worktree", network: "host" })).toThrow();
    expect(() => sandboxRunArguments({ worktree: "/" })).toThrow();
    expect(
      sandboxRunArguments({
        worktree: "/repo/worktree",
        network: RESTRICTED_NETWORK,
        proxy: "http://proxy:3128",
      }),
    ).toContain("HTTPS_PROXY=http://proxy:3128");
  });
});

describe("agent security documentation and handover", () => {
  it("documents the security boundary, sandbox and human settings checklist", () => {
    const doc = read("docs/agent-security.md");
    for (const phrase of [
      "OpenCode 2.1.4",
      "worktree",
      "not a security boundary",
      "allowlist",
      "network",
      "GitHub App",
      "fine-grained",
      "ruleset",
      "merge queue",
      "CODEOWNERS",
      "required checks",
      "single owner",
      "container",
      "credentials",
      "scoped batch approval",
      "gh issue create",
      "gh run rerun",
    ]) {
      expect(doc.toLowerCase(), phrase).toContain(phrase.toLowerCase());
    }
  });

  it("records merged B1/B2/B3 facts, the Phase C state, the #638 owner decision, the main-sync and issue-batch follow-ups in the handover", () => {
    const handover = read("docs/plan/agent-workflow-handover.md");
    for (const phrase of [
      "Current phase: Conductor issue-batch policy follow-up (Meta)",
      "Base SHA: 2b3d59e718a74ff8e6447b53f7e7b731535ffda9",
      "Next step: independent review of the local candidate, then Meta merge approval of the exact head SHA under the current exact-SHA gate",
      "## Conductor main-sync guard follow-up (Meta)",
      "## Conductor issue-batch policy follow-up (Meta)",
      "gh issue create",
      "scoped batch approval",
      "git merge --ff-only origin/main",
      "#638 is closed NOT PLANNED (owner decision 2026-12-21",
      "OpenCode 2.1.4 remains the current tool standard",
      "eval pack is harness-neutral",
      "## Phase B2",
      "Issue: #635",
      "Phase B3, #636",
      "PR: #640",
      "2e9591bc267138433715f34e78e234f8b2d21f34",
      "ea0b99fec8612872f79e5ddda0beb4d6fcb857b8",
      "50649006328",
      "50649006333",
      "#639",
      "PR: #642",
      "a6ad143da5bf5be1904a26b854d3bec30be91421",
      "04f35da839e8fa2ce099e165126d11ea1ea27cdc",
      "50667387200",
      "## Phase B3",
      "PR: #643",
      "a217a17c79c418926f0402ba84cbfa674d00cad9",
      "13e62265c5d9422f69664678d7a88d12e4d34741",
      "50674696395",
      "50675257992",
      "2m58s",
      "3m43s",
      "## Phase B4+B5",
      "Issues: #637 (B4) + #638 (B5)",
      "Owner-approved deferral (2026-12-20)",
      "Subsequent status (2026-12-21)",
      "Owner decision: #638 was closed as NOT PLANNED",
      "read-only worker subagent and DSH sandbox pilots are not pursued",
      "GridScalr must not lock its workflow to a specific AI agent or harness",
      "PR: #644",
      "e8775cca08000410b4ca6889346756cde7fa190b",
      "2247a5c63784f7d3b8e2d520a743e8aa308226a9",
      "50682345364",
      "#637 is closed",
      "## Phase C",
      "PR: #645",
      "973157058facc84e9af0217eec8a01f6ac4be80a",
      "b8fc2ed32a1763db4a611ab4cc02fb488e1632fa",
      "50757698419",
      "50757698512",
      "50757698354",
      "#630 closed",
      "effort comparison skipped",
      "check:agents",
      "1 500 changed lines",
      "actions/attest",
      "gh attestation verify",
      "Monthly workflow metrics",
      "docs/evals/report.md",
      "VERIFICATION_EVIDENCE_MODE",
      "three failed fix attempts",
      "separate docs-only handover PRs are skipped",
      "updates ride the phase PR",
      "## P3 cleanup — #639",
      "### Owner decision (2026-12-21)",
    ]) {
      expect(handover.includes(phrase), phrase).toBe(true);
    }
  });
});
