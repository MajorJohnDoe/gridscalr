import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "..");

function read(path: string) {
  return readFileSync(resolve(ROOT, path), "utf8");
}

interface Rule {
  action: string;
  resource: string;
  effect: string;
}

function parseAgentFrontmatter(path: string) {
  const text = read(path);
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const model = /^model:\s*(.+)$/m.exec(frontmatter)?.[1]?.trim() ?? "";
  const rules: Rule[] = [];
  let current: Partial<Rule> | null = null;
  for (const line of frontmatter.split(/\r?\n/)) {
    const action = /^\s*-\s*action:\s*"?([^"]+)"?\s*$/.exec(line);
    const resource = /^\s*resource:\s*"?([^"]+)"?\s*$/.exec(line);
    const effect = /^\s*effect:\s*"?([^"]+)"?\s*$/.exec(line);
    if (action) {
      if (current?.action && current.resource && current.effect) {
        rules.push(current as Rule);
      }
      current = { action: action[1] };
    } else if (resource && current) current.resource = resource[1];
    else if (effect && current) current.effect = effect[1];
  }
  if (current?.action && current.resource && current.effect) rules.push(current as Rule);
  return { text, frontmatter, model, rules };
}

const config = JSON.parse(read(".opencode/opencode.json")) as {
  default_agent?: string;
  compaction?: unknown;
  experimental?: unknown;
  permissions?: Rule[];
  policies?: Rule[];
  agents?: Record<string, unknown>;
};

const agents = {
  conductor: parseAgentFrontmatter(".opencode/agents/conductor.md"),
  worker: parseAgentFrontmatter(".opencode/agents/worker.md"),
  reviewer: parseAgentFrontmatter(".opencode/agents/reviewer.md"),
};

describe("agent role configuration and protected intent", () => {
  it("keeps the explicit model pin identical and leaves subagent depth unchanged", () => {
    for (const [role, agent] of Object.entries(agents)) {
      expect(agent.model, role).toBe("opencode-go/deepseek-v4.1-flash");
      expect(agent.model, role).not.toContain("#");
      expect(agent.frontmatter, role).not.toMatch(/subagent_depth/);
    }
    expect(config.default_agent).toBe("conductor");
    expect(config.compaction).toMatchObject({
      auto: true,
      background: true,
      buffer: "55%",
      keep: { tokens: 30000 },
    });
    expect(config.experimental).toBeUndefined();
    expect(read(".opencode/opencode.json")).not.toMatch(/subagent_depth/);
  });

  it("uses a fail-closed shell allowlist with hard-deny policies", () => {
    const permissions = config.permissions ?? [];
    expect(permissions.length).toBeGreaterThan(20);
    const shellRules = permissions.filter((rule) => rule.action === "shell");
    expect(shellRules[0]).toMatchObject({ resource: "*", effect: "deny" });
    for (const pattern of [
      "npm run *",
      "npm test *",
      "node scripts/*",
      "npx vitest *",
      "git status *",
      "git diff *",
      "git commit *",
      "git push *",
      "gh pr create *",
      "cargo test *",
      "export PATH=*",
      "pwd",
      "git branch -vv",
    ]) {
      expect(
        shellRules.some((rule) => rule.resource === pattern && rule.effect === "allow"),
        pattern,
      ).toBe(true);
    }
    const policies = config.policies ?? [];
    expect(policies.every((rule) => rule.action === "tool.use" && rule.effect === "deny")).toBe(
      true,
    );
    expect(
      shellRules.some(
        (rule) =>
          rule.effect === "allow" && /^gh issue create(?: |$)/.test(String(rule.resource ?? "")),
      ),
    ).toBe(false);
    expect(
      shellRules.some(
        (rule) =>
          rule.effect === "allow" && /^gh run rerun(?: |$)/.test(String(rule.resource ?? "")),
      ),
    ).toBe(false);
    const resources = policies.map((rule) => rule.resource);
    for (const pattern of [
      "shell:git push origin main*",
      "shell:git push * HEAD:main*",
      "shell:git push * --force*",
      "shell:git tag*",
      "shell:git merge",
      "shell:git merge --ff *",
      "shell:git merge *--no-ff*",
      "shell:git merge *--squash*",
      "shell:git merge *--continue*",
      "shell:git merge *--abort*",
      "shell:git config*",
      "shell:gh api*",
      "shell:gh workflow view*",
      "shell:gh workflow list*",
      "shell:gh workflow disable*",
      "shell:gh workflow enable*",
      "shell:gh workflow run ci.yml*",
      "shell:gh workflow run msix.yml*",
      "shell:gh release*",
      "shell:gh pr review*",
      "shell:gh auth status*--show-token*",
      "shell:gh auth status -t*",
      "edit:.git/*",
      "edit:*/.git/*",
      "read:*/.ssh/*",
      "read:*.env",
    ]) {
      expect(resources, pattern).toContain(pattern);
    }
    expect(resources.some((resource) => resource.startsWith("shell:gh pr merge"))).toBe(false);
    expect(resources.some((resource) => /^shell:gh issue\b/.test(resource))).toBe(false);
    for (const resource of [
      "shell:git merge*",
      "shell:git merge *",
      "shell:git merge --ff*",
      "shell:gh workflow*",
      "shell:gh workflow run*",
    ]) {
      expect(resources, resource).not.toContain(resource);
    }
  });

  it("gives the worker branch work only and keeps protected paths editable", () => {
    const workerRules = agents.worker.rules;
    for (const [action, resource] of [
      ["subagent", "*"],
      ["question", "*"],
      ["shell", "gh pr merge *"],
      ["shell", "gh pr comment *"],
      ["shell", "gh pr review *"],
      ["shell", "gh issue create *"],
      ["shell", "gh workflow *"],
      ["shell", "gh run download *"],
      ["shell", "gh run rerun *"],
      ["shell", "gh release *"],
      ["shell", "gh api *"],
      ["shell", "git tag *"],
      ["shell", "git merge *"],
      ["shell", "git push origin main*"],
      ["shell", "git push -u origin main*"],
      ["shell", "git push * HEAD:main*"],
      ["shell", "git push * --force*"],
      ["shell", "git worktree remove *"],
      ["shell", "git branch -D *"],
    ] as const) {
      expect(
        workerRules.some(
          (rule) => rule.action === action && rule.resource === resource && rule.effect === "deny",
        ),
        `${action} ${resource}`,
      ).toBe(true);
    }
    expect(
      workerRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^git merge(?: |$)/.test(rule.resource),
      ),
    ).toBe(false);
    expect(workerRules.some((rule) => rule.action === "edit" && rule.effect === "deny")).toBe(
      false,
    );
    expect(
      workerRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^gh issue create\b/.test(rule.resource),
      ),
    ).toBe(false);
    expect(
      workerRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^gh run rerun\b/.test(rule.resource),
      ),
    ).toBe(false);
    for (const protectedPath of [
      ".github/workflows/ci.yml",
      ".opencode/agents/worker.md",
      ".opencode/skills/verify/SKILL.md",
      "AGENTS.md",
      "docs/plan/conductor-prompt.md",
      "docs/evals/tasks.json",
      "docs/reliability-checklist.md",
      "security/policy.json",
      "scripts/check-local.mjs",
      "scripts/verification-evidence.mjs",
      "tests/agentShellGuard.test.ts",
    ]) {
      expect(
        (config.permissions ?? []).some(
          (rule) =>
            rule.action === "edit" &&
            rule.effect === "deny" &&
            (rule.resource === protectedPath || rule.resource === `${protectedPath}*`),
        ),
        protectedPath,
      ).toBe(false);
    }
  });

  it("keeps reviewer read-only with no write, comment, push or merge permission", () => {
    const reviewerRules = agents.reviewer.rules;
    expect(
      reviewerRules.some(
        (rule) => rule.action === "edit" && rule.resource === "*" && rule.effect === "deny",
      ),
    ).toBe(true);
    expect(
      reviewerRules.some(
        (rule) => rule.action === "shell" && rule.resource === "*" && rule.effect === "deny",
      ),
    ).toBe(true);
    for (const [resource, effect] of [
      ["gh pr merge *", "deny"],
      ["gh pr comment *", "deny"],
      ["gh pr review *", "deny"],
      ["gh pr create *", "deny"],
      ["gh pr edit *", "deny"],
      ["gh issue create *", "deny"],
      ["gh workflow *", "deny"],
      ["gh run download *", "deny"],
      ["gh run rerun *", "deny"],
      ["git push *", "deny"],
      ["git commit *", "deny"],
      ["git add *", "deny"],
    ] as const) {
      expect(
        reviewerRules.some(
          (rule) => rule.action === "shell" && rule.resource === resource && rule.effect === effect,
        ),
        resource,
      ).toBe(true);
    }
    expect(
      reviewerRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /gh pr (?:merge|comment|review|create|edit)|gh issue (?:create|comment|edit)/.test(
            rule.resource,
          ),
      ),
    ).toBe(false);
    expect(
      reviewerRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^git merge(?: |$)/.test(rule.resource),
      ),
    ).toBe(false);
    expect(agents.reviewer.text).toMatch(/no write|read-only/i);
    expect(agents.reviewer.text).toMatch(/merge/i);
  });

  it("makes the conductor the only merge-intended role and keeps its edit scope", () => {
    const conductorRules = agents.conductor.rules;
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" && rule.resource === "gh pr merge *" && rule.effect === "allow",
      ),
    ).toBe(true);
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" && rule.resource === "gh pr comment *" && rule.effect === "allow",
      ),
    ).toBe(true);
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.resource === "gh issue create *" &&
          rule.effect === "allow",
      ),
    ).toBe(true);
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.resource === "git merge --ff-only origin/main" &&
          rule.effect === "allow",
      ),
    ).toBe(true);
    const mergeDenyIndex = conductorRules.findIndex(
      (rule) =>
        rule.action === "shell" && rule.resource === "git merge *" && rule.effect === "deny",
    );
    const mergeAllowIndex = conductorRules.findIndex(
      (rule) =>
        rule.action === "shell" &&
        rule.resource === "git merge --ff-only origin/main" &&
        rule.effect === "allow",
    );
    expect(mergeDenyIndex).toBeGreaterThanOrEqual(0);
    expect(mergeAllowIndex).toBeGreaterThan(mergeDenyIndex);
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          rule.resource !== "git merge --ff-only origin/main" &&
          /^git merge(?: |$)/.test(rule.resource),
      ),
    ).toBe(false);
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" && rule.resource === "gh workflow *" && rule.effect === "deny",
      ),
    ).toBe(true);
    for (const resource of [
      "gh workflow run release.yml*",
      "gh run download *",
      "gh run rerun *",
    ]) {
      expect(
        conductorRules.some(
          (rule) =>
            rule.action === "shell" && rule.resource === resource && rule.effect === "allow",
        ),
        resource,
      ).toBe(true);
    }
    const workflowDenyIndex = conductorRules.findIndex(
      (rule) =>
        rule.action === "shell" && rule.resource === "gh workflow *" && rule.effect === "deny",
    );
    const workflowAllowIndex = conductorRules.findIndex(
      (rule) =>
        rule.action === "shell" &&
        rule.resource === "gh workflow run release.yml*" &&
        rule.effect === "allow",
    );
    expect(workflowDenyIndex).toBeGreaterThanOrEqual(0);
    expect(workflowAllowIndex).toBeGreaterThan(workflowDenyIndex);
    expect(
      conductorRules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /^gh workflow(?: |$)/.test(rule.resource) &&
          rule.resource !== "gh workflow run release.yml*",
      ),
    ).toBe(false);
    expect(
      conductorRules.some(
        (rule) => rule.action === "subagent" && rule.resource === "*" && rule.effect === "deny",
      ),
    ).toBe(true);
    expect(
      conductorRules.some(
        (rule) => rule.action === "edit" && rule.resource === "*" && rule.effect === "deny",
      ),
    ).toBe(true);
    expect(
      conductorRules.filter((rule) => rule.action === "edit" && rule.effect === "allow"),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ resource: "docs/*" }),
        expect.objectContaining({ resource: "README.md" }),
        expect.objectContaining({ resource: "AGENTS.md" }),
      ]),
    );
    expect(
      conductorRules.some((rule) => rule.action === "edit" && rule.resource === ".github/*"),
    ).toBe(false);
  });

  it("retains CODEOWNERS and Meta-tier coverage for protected surfaces", () => {
    const codeowners = read(".github/CODEOWNERS");
    const agents = read("AGENTS.md");
    const prompt = read("docs/plan/conductor-prompt.md");
    const protectedPaths = [
      ".github/",
      ".opencode/",
      "AGENTS.md",
      "docs/plan/conductor-prompt.md",
      "security/",
      "scripts/",
      "tests/",
    ];
    for (const path of [
      ...protectedPaths,
      "/docs/agent-security.md",
      "/docs/plan/agent-workflow-handover.md",
      "/docs/evals/",
      "/docs/reliability-checklist.md",
      "/sandbox/",
    ]) {
      const needle = path.startsWith("/") ? path : `/${path}`;
      expect(codeowners, needle).toContain(needle);
    }
    for (const path of protectedPaths) {
      expect(agents, `AGENTS.md Meta path ${path}`).toContain(path);
      expect(prompt, `conductor prompt Meta path ${path}`).toContain(path);
    }
    expect(codeowners.replace(/^#\s?/gm, "").replace(/\s+/g, " ")).toContain(
      "exact head SHA by default, or a covering owner-scoped batch approval",
    );
    expect(agents).toContain("explicit human approval");
    expect(agents).toContain("Protected paths stay");
    expect(prompt).toContain("explicit human approval");
    expect(prompt).toContain("Protected paths stay editable");
  });

  it("proves review and evidence gates load their rules from the base commit", () => {
    const workflow = read(".github/workflows/ci.yml");
    for (const script of ["review-verdict.mjs", "verification-evidence.mjs"]) {
      expect(workflow).toContain(`git cat-file -e "$BASE_SHA:scripts/${script}"`);
      expect(workflow).toContain(`git show "$BASE_SHA:scripts/${script}"`);
      expect(workflow).toContain(`node "$RUNNER_TEMP/${script}"`);
      expect(workflow).not.toMatch(
        new RegExp(`^\\s*node scripts/${script.replace(".", "\\.")}`, "m"),
      );
    }
    expect(workflow).toContain("REVIEW_VERDICT_ENFORCE: ${{ vars.REVIEW_VERDICT_ENFORCE }}");
    expect(workflow).toContain(
      "VERIFICATION_EVIDENCE_MODE: ${{ vars.VERIFICATION_EVIDENCE_MODE }}",
    );
    expect(workflow).toContain('git cat-file -e "$BASE_SHA:scripts/reliability-checklist.mjs"');
    expect(workflow).toContain('node "$RUNNER_TEMP/reliability-checklist.mjs" --base "$BASE_SHA"');
  });

  it("never commits credential-shaped strings in the new agent security files", () => {
    const patterns = [
      ["gh", "p_"].join(""),
      ["github", "_pat_"].join(""),
      ["gh", "o_"].join(""),
      ["AK", "IA"].join(""),
      "-----BEGIN " + "PRIVATE KEY-----",
      ["OPENAI", "_API_KEY="].join(""),
      ["GITHUB", "_TOKEN="].join(""),
    ];
    const files = [
      ".opencode/opencode.json",
      ".opencode/agents/conductor.md",
      ".opencode/agents/worker.md",
      ".opencode/agents/reviewer.md",
      ".opencode/plugins/agent-shell-guard.js",
      "scripts/agent-shell-parse.mjs",
      "scripts/agent-shell-common.mjs",
      "scripts/agent-shell-git-commands.mjs",
      "scripts/agent-shell-commands.mjs",
      "scripts/agent-shell-policy.mjs",
      "scripts/agent-git-hardening.mjs",
      "scripts/agent-git.mjs",
      "scripts/agent-sandbox.mjs",
      "docs/agent-security.md",
      "docs/plan/agent-workflow-handover.md",
    ];
    for (const file of files) {
      if (!existsSync(resolve(ROOT, file))) continue;
      const text = read(file);
      for (const pattern of patterns)
        expect(text.includes(pattern), `${file}: ${pattern}`).toBe(false);
    }
    expect(existsSync(resolve(ROOT, ".env"))).toBe(false);
  });
});
