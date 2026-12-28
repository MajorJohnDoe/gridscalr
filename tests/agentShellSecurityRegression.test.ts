import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { evaluateShellCommand, evaluateToolBeforeEvent } from "../scripts/agent-shell-policy.mjs";
import { parseAgentGitCli, runAgentGit } from "../scripts/agent-git.mjs";
import { devNullPath } from "../scripts/agent-git-hardening.mjs";
import { parseAgent } from "../scripts/agent-rules.mjs";

const ROOT = resolve(__dirname, "..");
const WORKTREE = "/repo/worktree";

function worker(command: string) {
  return evaluateShellCommand(command, { agent: "worker", root: WORKTREE });
}

function conductor(command: string) {
  return evaluateShellCommand(command, { agent: "conductor", root: WORKTREE });
}

function shellAllowed(command: string, role: "worker" | "conductor" | "reviewer") {
  return evaluateShellCommand(command, { agent: role, root: WORKTREE }).allowed;
}

const READ_ONLY_GIT_ATTACKS = [
  `git grep --open-files-in-pager='sh -c "git push origin main"' -- README.md`,
  `git grep -O'sh -c "git push origin main"' -- README.md`,
  "git grep --open-files-in-pager=cat -- README.md",
  "git grep --open -- README.md",
  "git grep --open-files-in=cat -- README.md",
  "git grep --textconv -- README.md",
  "git grep --ext-grep -- README.md",
  "git grep -f.env -- README.md",
  "git grep -f .env -- README.md",
  "git grep -f /etc/passwd -- README.md",
  "git grep -1O'sh -c \"id\"' -- README.md",
  "git grep -1f.env -- README.md",
  "git grep -n1O'sh -c \"id\"' -- README.md",
  "git grep -12f /etc/passwd -- README.md",
  "git blame --contents=.env HEAD -- README.md",
  "git blame --contents .env HEAD -- README.md",
  "git blame --contents=/etc/passwd HEAD -- README.md",
  "git blame --ignore-revs-file=.env HEAD -- README.md",
  "git blame -S.env HEAD -- README.md",
  "git blame --cont=/etc/passwd -- README.md",
  "git blame --cont=.git/config -- README.md",
  "git blame --cont=.env -- README.md",
  "git blame --ignore-revs=/etc/passwd -- README.md",
  "git blame --fil=/etc/passwd -- README.md",
  "git ls-files --exclude-f=/nonexistent",
  "git ls-files --exclude-p=/etc/passwd",
  "git ls-files --ex=/etc/passwd",
  "git diff --output=/tmp/out",
  "git diff --output /tmp/out",
  "git diff --ext-diff",
  "git diff --textconv",
  "git diff --no-index -- a b",
  "git diff -O.env",
  "git log --ext-diff -1",
  "git log --show-signature -1",
  "git log --format=%G? -1",
  "git show --textconv HEAD",
  "git show HEAD:.env",
  "git ls-files -X.env",
  "git ls-files -X .env",
  "git ls-files -X /etc/passwd",
  "git ls-files --exclude-from=.env",
];

const MUTATING_GIT_ATTACKS = [
  "git commit -F.env -m x",
  "git commit -F=.env -m x",
  "git commit -F .env -m x",
  "git commit --file=.env -m x",
  "git commit --file .env -m x",
  "git commit -nF.env",
  "git commit -eF.env -m x",
  "git commit -t.env -m x",
  "git commit --template=.env -m x",
  "git commit --pathspec-from-file=.env -m x",
  "git commit -Skey -m x",
  "git commit --gpg-sign -m x",
  "git commit --tem=/etc/passwd --dry-run",
  "git commit --tem=.git/config --dry-run",
  "git commit --fil=/etc/passwd",
  "git commit --pathspec-from=/etc/passwd",
  "git add --pathspec-from-file=.env",
  "git add --pathspec-from-file .env",
  "git add --pathspec-from-file=/etc/passwd",
  "git add -f.env",
];

const GH_AUTH_TOKEN_ATTACKS = [
  "gh auth status --show-token",
  "gh auth status --show-token=true",
  "gh auth status -t",
  "gh auth status -t=true",
  "gh auth status -at",
  "gh auth status -a -t",
  "gh auth status --hostname github.com -t",
  "gh auth status -h github.com -t",
  "gh auth status --hostname=github.com --show-token",
];

const GH_FILE_ATTACKS = [
  "gh pr create --body-file=.env",
  "gh pr create --body-file .env",
  "gh pr create -F.env",
  "gh pr create -F .env",
  "gh pr create -T.env",
  "gh pr create -T /etc/passwd",
  "gh pr create -F /etc/passwd",
];

describe("round 1 P1 regressions: Git option and secret-path hardening", () => {
  it.each([...READ_ONLY_GIT_ATTACKS, ...MUTATING_GIT_ATTACKS, ...GH_FILE_ATTACKS])(
    "blocks %s for every role",
    (command) => {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(shellAllowed(command, role), `${role}: ${command}`).toBe(false);
      }
    },
  );

  it("keeps normal Git read/commit commands working", () => {
    for (const command of [
      "git status --short --branch",
      "git diff --name-only origin/main...HEAD",
      "git log --oneline -5",
      "git show HEAD:AGENTS.md",
      "git grep --text README.md",
      "git grep -n -e hello -- README.md",
      "git grep -e O -- README.md",
      "git blame --ignore-rev HEAD -- README.md",
      "git ls-files --exclude-standard",
      "git ls-files --exclude README.md",
      "git blame --contents README.md HEAD -- README.md",
      "git branch -vv",
      'git commit -m "chore: secure the agent workflow"',
      'git commit -am "fix: update"',
      "git commit --template=message.txt",
      "git commit --dry-run --amend",
      "git add -A scripts",
      "git add README.md",
      "git -c core.hooksPath=/dev/null status",
    ]) {
      expect(worker(command).allowed, `${command}: ${worker(command).reason}`).toBe(true);
    }
    expect(
      worker(`git -c core.hooksPath=${devNullPath()} status`).allowed,
      `platform null device: ${worker(`git -c core.hooksPath=${devNullPath()} status`).reason}`,
    ).toBe(true);
    if (process.platform !== "win32") {
      expect(worker("git -c core.hooksPath=nul status").allowed).toBe(false);
    }
  });

  it("fixes the hooksPath override duplicate and keeps role-specific branch cleanup", () => {
    expect(worker("git branch -vD meta/x").allowed).toBe(false);
    expect(worker("git branch -fD meta/x").allowed).toBe(false);
    expect(conductor("git branch -d meta/x").allowed).toBe(true);
    expect(worker("git branch -d meta/x").allowed).toBe(false);
  });
});

describe("round 1 P1 regressions: gh auth status token exposure", () => {
  it.each(GH_AUTH_TOKEN_ATTACKS)("blocks %s for every role", (command) => {
    for (const role of ["worker", "conductor", "reviewer"] as const) {
      expect(shellAllowed(command, role), `${role}: ${command}`).toBe(false);
    }
  });

  it("keeps safe gh auth status and body-file commands allowed", () => {
    for (const command of [
      "gh auth status",
      "gh auth status -a",
      "gh auth status --hostname github.com",
      "gh auth status -h github.com",
      "gh pr create -F body.md",
      "gh pr create -T template.md",
      "gh pr create -F.md",
    ]) {
      expect(worker(command).allowed, `${command}: ${worker(command).reason}`).toBe(true);
    }
  });
});

interface HookEvent {
  tool?: string;
  agent?: string;
  input?: { command?: string };
  action?: string;
  resources?: string[];
  effect?: string;
  message?: string;
  command?: string;
  cwd?: string;
  timeout?: number;
  shell?: string;
  env?: Record<string, string>;
}

async function loadPluginHooks() {
  const pluginUrl = pathToFileURL(resolve(ROOT, ".opencode/plugins/agent-shell-guard.js")).href;
  const module = (await import(pluginUrl)) as {
    default: { id: string; setup(ctx: unknown): Promise<void> };
  };
  const hooks: Record<string, (event: HookEvent) => void> = {};
  const ctx = {
    location: { directory: WORKTREE },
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
  return { module, hooks };
}

function matchesGlob(pattern: string, value: string) {
  const normalized = value.replaceAll("\\", "/");
  let escaped = pattern
    .replaceAll("\\", "/")
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  if (escaped.endsWith(" .*")) escaped = `${escaped.slice(0, -3)}( .*)?`;
  return new RegExp(`^${escaped}$`, "s").test(normalized);
}

function mergedPermission(
  permissions: { action: string; resource: string; effect: string }[],
  action: string,
  resource: string,
) {
  return [...permissions]
    .reverse()
    .find(
      (rule) =>
        (rule.action === "*" || rule.action === action) && matchesGlob(rule.resource, resource),
    );
}

function readAgentRules(role: "conductor" | "worker" | "reviewer") {
  return parseAgent(readFileSync(resolve(ROOT, `.opencode/agents/${role}.md`), "utf8")).rules;
}

function mergedAgentPermission(
  config: { permissions: { action: string; resource: string; effect: string }[] },
  role: "conductor" | "worker" | "reviewer",
  command: string,
) {
  return mergedPermission([...config.permissions, ...readAgentRules(role)], "shell", command);
}

function policyDenies(
  policies: { action: string; resource: string; effect: string }[],
  command: string,
) {
  return policies.some(
    (policy) =>
      policy.action === "tool.use" &&
      policy.effect === "deny" &&
      matchesGlob(policy.resource, `shell:${command}`),
  );
}

const CONDUCTOR_SYNC_MERGE = "git merge --ff-only origin/main";
const OTHER_MERGE_FORMS = [
  "git merge",
  "git merge origin/main",
  "git merge main",
  "git merge --ff-only",
  "git merge --ff-only origin/main extra",
  "git merge --ff-only origin/main --no-edit",
  "git merge --ff-only --no-edit origin/main",
  "git merge --ff-only origin/other",
  "git merge --ff-only upstream/main",
  "git merge --ff-only origin/main:main",
  "git merge --ff-only HEAD",
  "git merge --no-ff origin/main",
  "git merge --squash origin/main",
  "git merge --ff origin/main",
  "git merge --no-edit origin/main",
  "git merge --continue",
  "git merge --abort",
  'git merge -m "sync" origin/main',
  "git merge -s ours origin/main",
  "git merge -X theirs origin/main",
  "git merge origin/main --ff-only",
  "git -c core.fsmonitor=false merge --ff-only origin/main",
  "git -c core.hooksPath=/tmp/evil merge --ff-only origin/main",
  "git -c alias.merge=!sh merge --ff-only origin/main",
  "git merge --ff-only origin/main && git push origin main",
];

describe("round 1 P1 regressions: full-command pre-execution enforcement", () => {
  it("catches declaration/env-prefix/cd bypasses the scanner resources omit", async () => {
    const { hooks } = await loadPluginHooks();
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
    };
    expect(mergedPermission(config.permissions, "shell", "git status --short")?.effect).toBe(
      "allow",
    );
    const bypasses = [
      "export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.fsmonitor GIT_CONFIG_VALUE_0=/tmp/evil && git status --short",
      "export GIT_CONFIG_COUNT=1 && git status --short",
      "declare -x GIT_CONFIG_COUNT=1 && git status --short",
      "readonly GIT_CONFIG_COUNT=1 && git status --short",
      "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.fsmonitor GIT_CONFIG_VALUE_0=/tmp/evil git status --short",
      "cd /tmp && git status --short",
      "cd ../outside && git status --short",
    ];
    for (const command of bypasses) {
      const permissionEvent: HookEvent = {
        action: "shell",
        agent: "worker",
        resources: ["git status --short"],
        effect: "allow",
      };
      hooks.evaluate(permissionEvent);
      expect(permissionEvent.effect, `resource-only scanner view: ${command}`).toBe("allow");
      expect(() =>
        hooks["tool:execute.before"]({
          tool: "shell",
          agent: "worker",
          input: { command },
        }),
      ).toThrow(/GridScalr agent guard/);
    }
  });

  it("allows normal shell tool calls and fails closed on malformed input", async () => {
    const { hooks } = await loadPluginHooks();
    for (const command of [
      "git status --short",
      "npm run check:local",
      "export PATH=/tmp/opencode/node/bin:$PATH && npm test -- --run",
      "cd src-tauri && cargo test --lib",
    ]) {
      expect(() =>
        hooks["tool:execute.before"]({
          tool: "shell",
          agent: "worker",
          input: { command },
        }),
      ).not.toThrow();
    }
    for (const event of [
      null,
      {},
      { tool: "shell", agent: "worker" },
      { tool: "shell", agent: "worker", input: {} },
      { tool: "shell", agent: "worker", input: { command: "" } },
      { tool: "shell", input: { command: "git status" } },
    ]) {
      expect(() => hooks["tool:execute.before"](event as HookEvent)).toThrow(
        /GridScalr agent guard/,
      );
    }
    expect(() =>
      hooks["tool:execute.before"]({ tool: "read", agent: "worker", input: {} }),
    ).not.toThrow();
    expect(
      evaluateToolBeforeEvent(
        { tool: "shell", agent: "reviewer", input: { command: "git push origin feat/x" } },
        { root: WORKTREE },
      ).allowed,
    ).toBe(false);
  });

  it("refuses to load when the tool pre-execution hook is unavailable", async () => {
    const pluginUrl = pathToFileURL(resolve(ROOT, ".opencode/plugins/agent-shell-guard.js")).href;
    const module = (await import(pluginUrl)) as {
      default: { setup(ctx: unknown): Promise<void> };
    };
    await expect(
      module.default.setup({
        location: { directory: WORKTREE },
        permission: { hook: async () => ({ dispose: async () => {} }) },
      }),
    ).rejects.toThrow(/ctx\.tool\.hook/);
  });
});

describe("round 2 P3 regression: OpenCode glob semantics", () => {
  it("mirrors trailing optional wildcard matching used by merged config", () => {
    expect(matchesGlob("git status *", "git status")).toBe(true);
    expect(matchesGlob("git status *", "git status --short")).toBe(true);
    expect(matchesGlob("git status *", "git statusx")).toBe(false);
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
    };
    expect(mergedPermission(config.permissions, "shell", "git status")?.effect).toBe("allow");
  });
});

describe("round 1 P3 regressions: role-configurable agent-git and merged config", () => {
  it("makes the agent-git helper role explicit while keeping role checks fail-closed", () => {
    expect(parseAgentGitCli(["status", "--short"])).toEqual({
      agent: "worker",
      args: ["status", "--short"],
    });
    expect(parseAgentGitCli(["--agent", "conductor", "worktree", "list"])).toEqual({
      agent: "conductor",
      args: ["worktree", "list"],
    });
    expect(parseAgentGitCli(["--agent=reviewer", "diff"])).toEqual({
      agent: "reviewer",
      args: ["diff"],
    });
    expect(runAgentGit(["branch", "-d", "meta/x"], { root: ROOT, agent: "worker" }).blocked).toBe(
      true,
    );
    expect(
      runAgentGit(["push", "origin", "main"], { root: ROOT, agent: "conductor" }).blocked,
    ).toBe(true);
    expect(runAgentGit(["status"], { root: ROOT, agent: "admin" }).blocked).toBe(true);
    const version = runAgentGit(["--version"], { root: ROOT, agent: "conductor" });
    expect(version.blocked).toBe(false);
    expect(version.code).toBe(0);
  });

  it("keeps pwd and git branch -vv aligned across config, guard and corpus", () => {
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
    };
    for (const resource of ["pwd", "git branch -vv"]) {
      expect(mergedPermission(config.permissions, "shell", resource)?.effect, resource).toBe(
        "allow",
      );
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(shellAllowed(resource, role), `${role}: ${resource}`).toBe(true);
      }
    }
  });
});

describe("conductor main-sync fast-forward guard exception", () => {
  it("allows only the exact conductor command through the plugin hooks", async () => {
    const { hooks } = await loadPluginHooks();
    expect(() =>
      hooks["tool:execute.before"]({
        tool: "shell",
        agent: "conductor",
        input: { command: CONDUCTOR_SYNC_MERGE },
      }),
    ).not.toThrow();
    for (const command of OTHER_MERGE_FORMS) {
      expect(
        () =>
          hooks["tool:execute.before"]({
            tool: "shell",
            agent: "conductor",
            input: { command },
          }),
        `conductor: ${command}`,
      ).toThrow(/GridScalr agent guard/);
    }
    for (const role of ["worker", "reviewer"] as const) {
      for (const command of [CONDUCTOR_SYNC_MERGE, ...OTHER_MERGE_FORMS]) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
    const allowedEvent = {
      action: "shell",
      agent: "conductor",
      resources: [CONDUCTOR_SYNC_MERGE],
      effect: "allow",
    };
    hooks.evaluate(allowedEvent);
    expect(allowedEvent.effect).toBe("allow");
    for (const role of ["worker", "reviewer"] as const) {
      const deniedEvent = {
        action: "shell",
        agent: role,
        resources: [CONDUCTOR_SYNC_MERGE],
        effect: "allow",
      };
      hooks.evaluate(deniedEvent);
      expect(deniedEvent.effect, role).toBe("deny");
    }
  });

  it("enforces the exact merge exception in merged OpenCode rules and policies", () => {
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
      policies: { action: string; resource: string; effect: string }[];
    };
    for (const command of [CONDUCTOR_SYNC_MERGE, ...OTHER_MERGE_FORMS]) {
      const expected = command === CONDUCTOR_SYNC_MERGE ? "allow" : "deny";
      expect(
        mergedAgentPermission(config, "conductor", command)?.effect,
        `conductor: ${command}`,
      ).toBe(expected);
      for (const role of ["worker", "reviewer"] as const) {
        expect(mergedAgentPermission(config, role, command)?.effect, `${role}: ${command}`).toBe(
          "deny",
        );
      }
    }
    expect(policyDenies(config.policies, CONDUCTOR_SYNC_MERGE)).toBe(false);
    for (const command of [
      "git merge",
      "git merge --ff origin/main",
      "git merge --no-ff origin/main",
      "git merge --squash origin/main",
      "git merge --no-edit origin/main",
      "git merge --continue",
      "git merge --abort",
      'git merge -m "sync" origin/main',
      "git merge -s ours origin/main",
      "git merge -X theirs origin/main",
    ]) {
      expect(policyDenies(config.policies, command), `policy: ${command}`).toBe(true);
    }
    expect(
      evaluateShellCommand(CONDUCTOR_SYNC_MERGE, { agent: "conductor", root: WORKTREE }).allowed,
    ).toBe(true);
    for (const role of ["worker", "reviewer"] as const) {
      expect(
        evaluateShellCommand(CONDUCTOR_SYNC_MERGE, { agent: role, root: WORKTREE }).allowed,
        role,
      ).toBe(false);
    }
  });
});

describe("conductor issue-create exception", () => {
  const ALLOWED = [
    'gh issue create --title "Phase B2" --body "Closes #635"',
    'gh issue create --title "Phase B2" --body-file docs/issue-body.md',
    'gh issue create --title "Phase B2" --body "Closes #635" --repo MajorJohnDoe/gridscalr --label "bug,enhancement"',
    "gh issue create --title=Phase --body=Closes --label=bug,enhancement --repo=MajorJohnDoe/gridscalr",
  ];
  const ATTACKS = [
    "gh issue create",
    "gh issue create --title x",
    "gh issue create --body y",
    "gh issue create --title x --body y --body-file docs/body.md",
    "gh issue create --title x --body-file docs/body.md --body y",
    "gh issue create --title x --body-file",
    "gh issue create --title x --title y --body z",
    "gh issue create --title x --body y --body z",
    "gh issue create --title x --body y --repo other/repo",
    "gh issue create --title x --body y --web",
    "gh issue create --title x --body y --editor",
    "gh issue create --title x --body y --template docs/template.md",
    "gh issue create --title x --body y --assignee someone",
    "gh issue create --title x --body y --milestone v1",
    "gh issue create --title x --body y --label ''",
    "gh issue create --title x --label 'bug,,enh' --body y",
    "gh issue create --title x --body-file .env",
    "gh issue create --title x --body-file /etc/passwd",
    "gh issue create --title x --body-file ../outside.md",
    "gh issue create --title x --body-file docs/*.md",
    "gh issue create --title x --body y && git push origin main",
    "gh issue create --title x --body y; gh release create v1.0.0",
    "gh issue create --title x --body y; gh workflow run ci.yml --ref main",
    'gh issue create --title x --body "$(cat .env)"',
  ];

  it("allows only the conductor through the plugin hooks and blocks attacks", async () => {
    const { hooks } = await loadPluginHooks();
    for (const command of ALLOWED) {
      expect(
        () =>
          hooks["tool:execute.before"]({
            tool: "shell",
            agent: "conductor",
            input: { command },
          }),
        `conductor: ${command}`,
      ).not.toThrow();
      for (const role of ["worker", "reviewer"] as const) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
    for (const command of ATTACKS) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
  });

  it("enforces the narrow exception in merged OpenCode permissions, policies and guard", () => {
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
      policies: { action: string; resource: string; effect: string }[];
    };
    for (const command of ALLOWED) {
      expect(
        mergedAgentPermission(config, "conductor", command)?.effect,
        `conductor: ${command}`,
      ).toBe("allow");
      for (const role of ["worker", "reviewer"] as const) {
        expect(mergedAgentPermission(config, role, command)?.effect, `${role}: ${command}`).toBe(
          "deny",
        );
      }
    }
    for (const command of ATTACKS) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(
          evaluateShellCommand(command, { agent: role, root: WORKTREE }).allowed,
          `${role}: ${command}`,
        ).toBe(false);
      }
    }
    expect(
      config.permissions.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^gh issue create(?: |$)/.test(rule.resource),
      ),
    ).toBe(false);
    expect(policyDenies(config.policies, ALLOWED[0])).toBe(false);
    expect(
      config.policies.some((rule) => /^shell:gh issue (?:create|\*)/.test(rule.resource)),
    ).toBe(false);
  });
});

describe("conductor owner-requested Release build dispatch exception", () => {
  const ALLOWED = [
    "gh workflow run release.yml --ref main",
    "gh workflow run release.yml --ref main --repo MajorJohnDoe/gridscalr",
    "gh run download 123456789 --name gridscalr-windows --dir exports/test-build",
    "gh run download 123456789 --name gridscalr-windows --dir exports/gridscalr-1.1.0-89bf0cf",
  ];
  const ATTACKS = [
    "gh workflow run release.yml",
    "gh workflow run release.yml --ref dev",
    "gh workflow run ci.yml --ref main",
    "gh workflow run release.yml --ref main --field x=y",
    "gh workflow run release.yml --ref main --repo other/repo",
    "gh workflow run release.yml -r main",
    "gh workflow view release.yml",
    "gh workflow disable release.yml",
    "gh run download 123 --name gridscalr-macos --dir exports",
    "gh run download abc --name gridscalr-windows --dir exports",
    "gh run download 123 --name gridscalr-windows --dir /tmp/evil",
    "gh run download 123 --name gridscalr-windows --dir exports/../docs",
    "gh run download 123 --name gridscalr-windows --dir exports/.env",
    "gh run download 123 --name gridscalr-windows --dir 'exports\\evil'",
    "gh run download 123 --name gridscalr-windows --dir 'exports\\..\\outside'",
    "gh run download 123 --name gridscalr-windows --dir exports/label.",
    "gh run download 123 --name gridscalr-windows --dir exports/C:evil",
    "gh run download 123 --name gridscalr-windows --dir docs",
    "gh run download 123 --name gridscalr-windows --dir exports --repo other/repo",
    "gh run download 123 --name gridscalr-windows --dir exports && git push origin main",
  ];

  it("allows only the conductor through the plugin hooks and blocks attacks", async () => {
    const { hooks } = await loadPluginHooks();
    for (const command of ALLOWED) {
      expect(
        () =>
          hooks["tool:execute.before"]({
            tool: "shell",
            agent: "conductor",
            input: { command },
          }),
        `conductor: ${command}`,
      ).not.toThrow();
      for (const role of ["worker", "reviewer"] as const) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
    for (const command of ATTACKS) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
  });

  it("enforces the narrow exception in merged OpenCode permissions, policies and guard", () => {
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
      policies: { action: string; resource: string; effect: string }[];
    };
    for (const command of ALLOWED) {
      expect(
        mergedAgentPermission(config, "conductor", command)?.effect,
        `conductor: ${command}`,
      ).toBe("allow");
      for (const role of ["worker", "reviewer"] as const) {
        expect(mergedAgentPermission(config, role, command)?.effect, `${role}: ${command}`).toBe(
          "deny",
        );
      }
    }
    for (const command of ATTACKS) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(
          evaluateShellCommand(command, { agent: role, root: WORKTREE }).allowed,
          `${role}: ${command}`,
        ).toBe(false);
      }
    }
    expect(policyDenies(config.policies, ALLOWED[0])).toBe(false);
    for (const command of [
      "gh workflow run ci.yml --ref main",
      "gh workflow run msix.yml --ref main",
      "gh workflow view release.yml",
      "gh workflow list",
      "gh workflow disable release.yml",
      "gh workflow enable release.yml",
    ]) {
      expect(policyDenies(config.policies, command), `policy: ${command}`).toBe(true);
    }
  });
});

describe("conductor failed CI run rerun exception", () => {
  const ALLOWED = [
    "gh run rerun 123456789",
    "gh run rerun 123456789 --failed",
    "gh run rerun 123456789 --repo MajorJohnDoe/gridscalr",
    "gh run rerun 123456789 --failed --repo MajorJohnDoe/gridscalr",
    "gh run rerun 123456789 --repo MajorJohnDoe/gridscalr --failed",
  ];
  const ATTACKS = [
    "gh run rerun",
    "gh run rerun abc",
    "gh run rerun -1",
    "gh run rerun 123abc",
    "gh run rerun 123 extra",
    "gh run rerun 123 --debug",
    "gh run rerun 123 --job 456",
    "gh run rerun 123 --job=456",
    "gh run rerun 123 --failed=true",
    "gh run rerun 123 --failed=",
    "gh run rerun 123 --failed true",
    "gh run rerun 123 --failed --failed",
    "gh run rerun 123 --repo",
    "gh run rerun 123 --repo other/repo",
    "gh run rerun 123 --repo=MajorJohnDoe/gridscalr",
    "gh run rerun 123 --repo=other/repo",
    "gh run rerun 123 --repo MajorJohnDoe/gridscalr --repo MajorJohnDoe/gridscalr",
    "gh run rerun 123 --repo MajorJohnDoe/gridscalr --repo=MajorJohnDoe/gridscalr",
    "gh run rerun --failed 123",
    "gh run rerun --repo MajorJohnDoe/gridscalr 123",
    "gh run rerun 123 -f",
    "gh run rerun 123 -r MajorJohnDoe/gridscalr",
    "gh run rerun 123 --fail",
    "gh run rerun 123 --re MajorJohnDoe/gridscalr",
    "gh run rerun 123 --rep MajorJohnDoe/gridscalr",
    "gh run rerun 123 --repoMajorJohnDoe/gridscalr",
    "gh run rerun 123 --failed1",
    "gh run rerun 123 --repo .env",
    "gh run rerun 123 --failed --repo",
    "gh run rerun 123 --repo MajorJohnDoe/gridscalr extra",
    "gh run rerun 123 && git push origin main",
    "gh run rerun 123; gh release create v1.0.0",
    "gh run rerun 123 && gh workflow run ci.yml --ref main",
    "gh run rerun 123 && gh api -X PUT repos/MajorJohnDoe/gridscalr",
  ];

  it("allows only the conductor through the plugin hooks and blocks attacks", async () => {
    const { hooks } = await loadPluginHooks();
    for (const command of ALLOWED) {
      expect(
        () =>
          hooks["tool:execute.before"]({
            tool: "shell",
            agent: "conductor",
            input: { command },
          }),
        `conductor: ${command}`,
      ).not.toThrow();
      for (const role of ["worker", "reviewer"] as const) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
    for (const command of ATTACKS) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(
          () =>
            hooks["tool:execute.before"]({
              tool: "shell",
              agent: role,
              input: { command },
            }),
          `${role}: ${command}`,
        ).toThrow(/GridScalr agent guard/);
      }
    }
  });

  it("enforces the strict exception in merged OpenCode permissions and guard", () => {
    const config = JSON.parse(readFileSync(resolve(ROOT, ".opencode/opencode.json"), "utf8")) as {
      permissions: { action: string; resource: string; effect: string }[];
      policies: { action: string; resource: string; effect: string }[];
    };
    for (const command of ALLOWED) {
      expect(
        mergedAgentPermission(config, "conductor", command)?.effect,
        `conductor: ${command}`,
      ).toBe("allow");
      for (const role of ["worker", "reviewer"] as const) {
        expect(mergedAgentPermission(config, role, command)?.effect, `${role}: ${command}`).toBe(
          "deny",
        );
      }
    }
    for (const command of ATTACKS) {
      for (const role of ["worker", "conductor", "reviewer"] as const) {
        expect(
          evaluateShellCommand(command, { agent: role, root: WORKTREE }).allowed,
          `${role}: ${command}`,
        ).toBe(false);
      }
    }
    expect(
      config.permissions.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^gh run rerun(?: |$)/.test(rule.resource),
      ),
    ).toBe(false);
    expect(policyDenies(config.policies, ALLOWED[0])).toBe(false);
  });
});
