import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  MAX_SKILL_BYTES,
  REQUIRED_DOC_RULES,
  REQUIRED_ROOT_POINTERS,
  agentPolicyProblems,
  checkAgents,
  parseSkillsTable,
  pathAgentsProblems,
  pointerProblems,
  requiredDocRuleProblems,
  rootProblems,
  sizeProblems,
  skillProblems,
} from "../scripts/agent-rules.mjs";

const ROOT = resolve(__dirname, "..");

function read(path: string) {
  return readFileSync(resolve(ROOT, path), "utf8");
}

function liveAgents() {
  const agentTexts = new Map<string, string>();
  for (const role of ["conductor", "worker", "reviewer"]) {
    agentTexts.set(`.opencode/agents/${role}.md`, read(`.opencode/agents/${role}.md`));
  }
  return { configText: read(".opencode/opencode.json"), agentTexts };
}

function liveDocs() {
  return new Map(REQUIRED_DOC_RULES.map((rule) => [rule.path, read(rule.path)]));
}

function liveCheckInputs() {
  const { configText, agentTexts } = liveAgents();
  const pathAgents = new Map();
  for (const path of [
    "src-tauri/AGENTS.md",
    "src/features/AGENTS.md",
    "tests/AGENTS.md",
    "scripts/AGENTS.md",
  ]) {
    pathAgents.set(path, read(path));
  }
  const skills = new Map<string, Map<string, string>>();
  const markdownFiles = new Map<string, string>();
  for (const entry of readdirSync(resolve(ROOT, ".opencode/skills"), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = `.opencode/skills/${entry.name}/SKILL.md`;
    skills.set(entry.name, new Map([["SKILL.md", read(path)]]));
    markdownFiles.set(path, read(path));
  }
  markdownFiles.set(".opencode/skills/README.md", read(".opencode/skills/README.md"));
  return {
    rootText: read("AGENTS.md"),
    pathAgents,
    configText,
    agentTexts,
    skills,
    readmeText: read(".opencode/skills/README.md"),
    licenseExists: existsSync(resolve(ROOT, ".opencode/skills/LICENSE-mattpocock-skills.txt")),
    markdownFiles,
    docs: liveDocs(),
    exists: (path: string) => existsSync(resolve(ROOT, path)),
  };
}

function validSkill(extra = "") {
  return `---\nname: Demo\ndescription: Use this demo skill.\n---\n\n# Demo\n${extra}`;
}

function validReadme() {
  return [
    "# Agent skills",
    "",
    "`AGENTS.md` is authoritative. Adapted from [`mattpocock/skills`](https://github.com/mattpocock/skills)",
    "at commit `5863806` (MIT). The licence is `LICENSE-mattpocock-skills.txt`.",
    "**Third-party skills are reviewed** for provenance before adoption.",
    "",
    "| ID | Use it when |",
    "| --- | --- |",
    "| `demo` | Demonstrating the rules |",
  ].join("\n");
}

describe("root and path AGENTS budgets", () => {
  it("reports line and byte overflows, undersize and missing pointers", () => {
    const bigLines = `${"x\n".repeat(251)}`;
    expect(sizeProblems("AGENTS.md", bigLines, { maxLines: 250 }).join("\n")).toContain(
      "exceeds the maximum 250",
    );
    expect(sizeProblems("AGENTS.md", "x\n", { minLines: 150 }).join("\n")).toContain(
      "below the minimum 150",
    );
    expect(
      sizeProblems("AGENTS.md", `${"x".repeat(100)}\n`, { maxBytes: 50 }).join("\n"),
    ).toContain("exceeds the maximum 50");
    expect(sizeProblems("AGENTS.md", "x\n", { minBytes: 50 }).join("\n")).toContain(
      "below the minimum 50",
    );
    expect(rootProblems("short", REQUIRED_ROOT_POINTERS).join("\n")).toContain(
      "missing required pointer docs/agent-security.md",
    );
  });

  it("requires every path-scoped AGENTS.md and rejects oversized content", () => {
    const good = "Root `AGENTS.md` is authoritative.\n";
    const map = new Map([
      ["src-tauri/AGENTS.md", good],
      ["src/features/AGENTS.md", good],
      ["tests/AGENTS.md", good],
      ["scripts/AGENTS.md", `${good}${"x\n".repeat(80)}`],
    ]);
    const issues = pathAgentsProblems(map).join("\n");
    expect(issues).toContain("scripts/AGENTS.md: 81 lines exceeds the maximum 80");
    const missing = new Map([["src-tauri/AGENTS.md", good]]);
    expect(pathAgentsProblems(missing).join("\n")).toContain(
      "src/features/AGENTS.md: missing path-scoped AGENTS.md",
    );
    expect(pathAgentsProblems(new Map([["src-tauri/AGENTS.md", "plain"]])).join("\n")).toContain(
      "must state that root AGENTS.md is authoritative",
    );
  });

  it("passes the live repository through the full pure check", () => {
    const result = checkAgents(liveCheckInputs());
    expect(result.issues).toEqual([]);
    expect(result.summary).toContain("Agent rules check passed");
  });

  it("proves root pointers resolve to the relocated label and milestone rules", () => {
    const docs = liveDocs();
    const rootText = read("AGENTS.md");
    expect(requiredDocRuleProblems({ docs, rootText })).toEqual([]);

    const conductorPath = "docs/plan/conductor-prompt.md";
    const prompt = docs.get(conductorPath)!;
    for (const [mutation, expected] of [
      [
        prompt.replace("## Issue labels, milestones and P3", "## Removed"),
        "missing relocated rule",
      ],
      [prompt.replace("Use type labels", "Use labels"), "Use type labels"],
      [
        prompt.replace("Use milestones for release scope, not priority labels.", ""),
        "Use milestones for release scope",
      ],
      [
        prompt.replace("Only work that is", "Nothing"),
        "Only work that is actually planned for a release",
      ],
      [
        prompt.replaceAll("Archive old phases", "Remove old phases"),
        "Archive old phases so the conductor reads only the current state",
      ],
    ] as const) {
      const mutated = new Map(docs);
      mutated.set(conductorPath, mutation);
      expect(requiredDocRuleProblems({ docs: mutated, rootText }).join("\n")).toContain(expected);
    }

    const releasingPath = "docs/releasing.md";
    const releasingMissing = new Map(docs);
    releasingMissing.set(
      releasingPath,
      docs.get(releasingPath)!.replace("Deferred documentation", "Removed documentation"),
    );
    expect(requiredDocRuleProblems({ docs: releasingMissing, rootText }).join("\n")).toContain(
      "Deferred documentation is cleared before a release tag",
    );

    const rootWithoutAnchor = rootText.replace("#issue-labels-milestones-and-p3", "#removed");
    expect(requiredDocRuleProblems({ docs, rootText: rootWithoutAnchor }).join("\n")).toContain(
      "missing pointer needle #issue-labels-milestones-and-p3",
    );
  });

  it("fails the full check when a linked relocated-rules section is missing", () => {
    const inputs = liveCheckInputs();
    const docs = new Map(inputs.docs);
    docs.set(
      "docs/plan/conductor-prompt.md",
      docs
        .get("docs/plan/conductor-prompt.md")!
        .replace("Use milestones for release scope, not priority labels.", "Use release labels."),
    );
    const result = checkAgents({ ...inputs, docs });
    expect(result.issues.join("\n")).toContain("missing relocated rule");
  });

  it("keeps a valid CLI invocation", () => {
    const result = spawnSync(process.execPath, [resolve(ROOT, "scripts/check-agents.mjs")], {
      cwd: ROOT,
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("Agent rules check passed");
  });
});

describe("agent model pin, permissions and subagent-depth baseline", () => {
  it("passes the shipped agent files and config", () => {
    expect(agentPolicyProblems(liveAgents())).toEqual([]);
  });

  it("fails a model-pin mismatch and an uncommitted effort variant", () => {
    const { configText, agentTexts } = liveAgents();
    const mismatched = new Map(agentTexts);
    mismatched.set(
      ".opencode/agents/worker.md",
      mismatched
        .get(".opencode/agents/worker.md")!
        .replace("model: opencode-go/deepseek-v4.1-flash", "model: opencode-go/other-model#max"),
    );
    const issues = agentPolicyProblems({ configText, agentTexts: mismatched }).join("\n");
    expect(issues).toContain("model pin mismatch");
    expect(issues).toContain("uncommitted #effort variant");
    const dashed = new Map(agentTexts);
    dashed.set(
      ".opencode/agents/conductor.md",
      dashed
        .get(".opencode/agents/conductor.md")!
        .replace(
          "model: opencode-go/deepseek-v4.1-flash",
          "model: opencode-go/deepseek-v4.1-flash#max",
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: dashed }).join("\n")).toContain(
      "model pin mismatch",
    );
  });

  it("fails subagent_depth drift in config or agent text", () => {
    const { configText, agentTexts } = liveAgents();
    const config = JSON.parse(configText) as Record<string, unknown>;
    config.experimental = { subagent_depth: 2 };
    expect(
      agentPolicyProblems({ configText: JSON.stringify(config), agentTexts }).join("\n"),
    ).toContain("subagent_depth drift");
    const drifted = new Map(agentTexts);
    drifted.set(
      ".opencode/agents/worker.md",
      `${drifted.get(".opencode/agents/worker.md")!}\nsubagent_depth: 2\n`,
    );
    expect(agentPolicyProblems({ configText, agentTexts: drifted }).join("\n")).toContain(
      "worker.md: subagent_depth drift",
    );
  });

  it("fails permission baseline changes", () => {
    const { configText, agentTexts } = liveAgents();
    const worker = new Map(agentTexts);
    worker.set(
      ".opencode/agents/worker.md",
      worker
        .get(".opencode/agents/worker.md")!
        .replace(
          '  - action: subagent\n    resource: "*"\n    effect: deny',
          '  - action: subagent\n    resource: "explore"\n    effect: allow',
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: worker }).join("\n")).toContain(
      "worker: subagent allow rules are not allowed",
    );
    const reviewer = new Map(agentTexts);
    reviewer.set(
      ".opencode/agents/reviewer.md",
      reviewer
        .get(".opencode/agents/reviewer.md")!
        .replace(
          '  - action: shell\n    resource: "gh pr merge *"\n    effect: deny',
          '  - action: shell\n    resource: "gh pr merge *"\n    effect: allow',
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: reviewer }).join("\n")).toContain(
      "reviewer: must not have write/comment/push/merge shell permissions",
    );
    const conductor = new Map(agentTexts);
    conductor.set(
      ".opencode/agents/conductor.md",
      conductor
        .get(".opencode/agents/conductor.md")!
        .replace('  - action: edit\n    resource: "*"\n    effect: deny', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: conductor }).join("\n")).toContain(
      "conductor: edit * must stay denied",
    );
    const mergeAllow = new Map(agentTexts);
    mergeAllow.set(
      ".opencode/agents/conductor.md",
      mergeAllow
        .get(".opencode/agents/conductor.md")!
        .replace(
          '  - action: shell\n    resource: "git merge --ff-only origin/main"\n    effect: allow',
          "",
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: mergeAllow }).join("\n")).toContain(
      "conductor: exact git merge --ff-only origin/main allow is missing",
    );
    const workflowAllow = new Map(agentTexts);
    workflowAllow.set(
      ".opencode/agents/conductor.md",
      workflowAllow
        .get(".opencode/agents/conductor.md")!
        .replace(
          '  - action: shell\n    resource: "gh workflow run release.yml*"\n    effect: allow',
          "",
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: workflowAllow }).join("\n")).toContain(
      "conductor: narrow Release build dispatch allow is missing",
    );
    const downloadAllow = new Map(agentTexts);
    downloadAllow.set(
      ".opencode/agents/conductor.md",
      downloadAllow
        .get(".opencode/agents/conductor.md")!
        .replace('  - action: shell\n    resource: "gh run download *"\n    effect: allow', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: downloadAllow }).join("\n")).toContain(
      "conductor: narrow Release artifact download allow is missing",
    );
    const rerunAllow = new Map(agentTexts);
    rerunAllow.set(
      ".opencode/agents/conductor.md",
      rerunAllow
        .get(".opencode/agents/conductor.md")!
        .replace('  - action: shell\n    resource: "gh run rerun *"\n    effect: allow', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: rerunAllow }).join("\n")).toContain(
      "conductor: gh run rerun allow is missing.",
    );
    const issueCreateAllow = new Map(agentTexts);
    issueCreateAllow.set(
      ".opencode/agents/conductor.md",
      issueCreateAllow
        .get(".opencode/agents/conductor.md")!
        .replace('  - action: shell\n    resource: "gh issue create *"\n    effect: allow', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: issueCreateAllow }).join("\n")).toContain(
      "conductor: gh issue create allow is missing",
    );
    const workerIssueDeny = new Map(agentTexts);
    workerIssueDeny.set(
      ".opencode/agents/worker.md",
      workerIssueDeny
        .get(".opencode/agents/worker.md")!
        .replace('  - action: shell\n    resource: "gh issue create *"\n    effect: deny', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: workerIssueDeny }).join("\n")).toContain(
      "worker: missing shell deny gh issue create *",
    );
    const workerIssueAllow = new Map(agentTexts);
    workerIssueAllow.set(
      ".opencode/agents/worker.md",
      workerIssueAllow
        .get(".opencode/agents/worker.md")!
        .replace(
          '  - action: shell\n    resource: "gh issue create *"\n    effect: deny',
          '  - action: shell\n    resource: "gh issue create *"\n    effect: allow',
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: workerIssueAllow }).join("\n")).toContain(
      "worker: must not be allowed to create issues",
    );
    const workerRerunDeny = new Map(agentTexts);
    workerRerunDeny.set(
      ".opencode/agents/worker.md",
      workerRerunDeny
        .get(".opencode/agents/worker.md")!
        .replace('  - action: shell\n    resource: "gh run rerun *"\n    effect: deny', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: workerRerunDeny }).join("\n")).toContain(
      "worker: missing shell deny gh run rerun *",
    );
    const workerRerunAllow = new Map(agentTexts);
    workerRerunAllow.set(
      ".opencode/agents/worker.md",
      workerRerunAllow
        .get(".opencode/agents/worker.md")!
        .replace(
          '  - action: shell\n    resource: "gh run rerun *"\n    effect: deny',
          '  - action: shell\n    resource: "gh run rerun *"\n    effect: allow',
        ),
    );
    expect(agentPolicyProblems({ configText, agentTexts: workerRerunAllow }).join("\n")).toContain(
      "worker: must not be allowed to rerun CI runs.",
    );
    const reviewerIssueDeny = new Map(agentTexts);
    reviewerIssueDeny.set(
      ".opencode/agents/reviewer.md",
      reviewerIssueDeny
        .get(".opencode/agents/reviewer.md")!
        .replace('  - action: shell\n    resource: "gh issue create *"\n    effect: deny', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: reviewerIssueDeny }).join("\n")).toContain(
      "reviewer: missing shell deny gh issue create *",
    );
    const reviewerRerunDeny = new Map(agentTexts);
    reviewerRerunDeny.set(
      ".opencode/agents/reviewer.md",
      reviewerRerunDeny
        .get(".opencode/agents/reviewer.md")!
        .replace('  - action: shell\n    resource: "gh run rerun *"\n    effect: deny', ""),
    );
    expect(agentPolicyProblems({ configText, agentTexts: reviewerRerunDeny }).join("\n")).toContain(
      "reviewer: missing shell deny gh run rerun *",
    );
    const commonIssueAllow = JSON.parse(configText) as {
      permissions: { action: string; resource: string; effect: string }[];
    };
    commonIssueAllow.permissions.push({
      action: "shell",
      resource: "gh issue create *",
      effect: "allow",
    });
    expect(
      agentPolicyProblems({
        configText: JSON.stringify(commonIssueAllow),
        agentTexts,
      }).join("\n"),
    ).toContain("gh issue create must stay out of the common allowlist");
    const commonRerunAllow = JSON.parse(configText) as {
      permissions: { action: string; resource: string; effect: string }[];
    };
    commonRerunAllow.permissions.push({
      action: "shell",
      resource: "gh run rerun *",
      effect: "allow",
    });
    expect(
      agentPolicyProblems({
        configText: JSON.stringify(commonRerunAllow),
        agentTexts,
      }).join("\n"),
    ).toContain("gh run rerun must stay out of the common allowlist");
    const issuePolicy = JSON.parse(configText) as {
      policies: { action: string; resource: string; effect: string }[];
    };
    issuePolicy.policies.push({
      action: "tool.use",
      resource: "shell:gh issue create*",
      effect: "deny",
    });
    expect(
      agentPolicyProblems({
        configText: JSON.stringify(issuePolicy),
        agentTexts,
      }).join("\n"),
    ).toContain("generic issue hard-deny shell:gh issue create* would block");
    const workflowPolicy = JSON.parse(configText) as { policies: { resource?: string }[] };
    workflowPolicy.policies = workflowPolicy.policies.map((rule) =>
      rule.resource === "shell:gh workflow view*"
        ? { ...rule, resource: "shell:gh workflow*" }
        : rule,
    );
    expect(
      agentPolicyProblems({
        configText: JSON.stringify(workflowPolicy),
        agentTexts,
      }).join("\n"),
    ).toContain(
      "generic workflow hard-deny shell:gh workflow* would block the conductor Release build dispatch",
    );
    const genericPolicy = JSON.parse(configText) as { policies: { resource?: string }[] };
    genericPolicy.policies = genericPolicy.policies.map((rule) =>
      rule.resource === "shell:git merge *--no-ff*"
        ? { ...rule, resource: "shell:git merge*" }
        : rule,
    );
    expect(
      agentPolicyProblems({
        configText: JSON.stringify(genericPolicy),
        agentTexts,
      }).join("\n"),
    ).toContain("generic merge hard-deny shell:git merge* would block the conductor fast-forward");
    const config = JSON.parse(configText) as { permissions: unknown[] };
    config.permissions = config.permissions.filter(
      (rule) => (rule as { action: string }).action !== "shell",
    );
    expect(
      agentPolicyProblems({ configText: JSON.stringify(config), agentTexts }).join("\n"),
    ).toContain("shell allowlist must start with a deny * rule");
  });
});

describe("skills README, descriptions, provenance and size", () => {
  const base = () => ({
    skills: new Map([["demo", new Map([["SKILL.md", validSkill()]])]]),
    readmeText: validReadme(),
    licenseExists: true,
  });

  it("passes a valid skill and README table", () => {
    expect(skillProblems(base())).toEqual([]);
    expect(parseSkillsTable(validReadme()).rows.get("demo")).toBe("Demonstrating the rules");
  });

  it("fails a skill over 20 KB or with a missing/oversized description", () => {
    const oversized = base();
    oversized.skills = new Map([
      ["demo", new Map([["SKILL.md", validSkill("x".repeat(MAX_SKILL_BYTES + 1))]])],
    ]);
    expect(skillProblems(oversized).join("\n")).toContain("must stay under 20000");

    const missing = base();
    missing.skills = new Map([["demo", new Map([["SKILL.md", "no frontmatter\n"]])]]);
    expect(skillProblems(missing).join("\n")).toContain("frontmatter description is missing");

    const long = base();
    long.skills = new Map([
      ["demo", new Map([["SKILL.md", `---\nname: Demo\ndescription: ${"x".repeat(1030)}\n---\n`]])],
    ]);
    expect(skillProblems(long).join("\n")).toContain("description is 1030 chars");
  });

  it("fails missing, extra, duplicate or empty README table rows", () => {
    const missingRow = base();
    missingRow.readmeText = validReadme().replace("| `demo` | Demonstrating the rules |", "");
    expect(skillProblems(missingRow).join("\n")).toContain("missing table row for skill demo");

    const extraRow = base();
    extraRow.readmeText = validReadme().replace(
      "| `demo` | Demonstrating the rules |",
      "| `demo` | Demonstrating the rules |\n| `ghost` | Not a real skill |",
    );
    expect(skillProblems(extraRow).join("\n")).toContain("table row ghost has no skill directory");

    const duplicate = base();
    duplicate.readmeText = validReadme().replace(
      "| `demo` | Demonstrating the rules |",
      "| `demo` | Demonstrating the rules |\n| `demo` | Another row |",
    );
    expect(skillProblems(duplicate).join("\n")).toContain("duplicate table row demo");

    const empty = base();
    empty.readmeText = validReadme().replace(
      "| `demo` | Demonstrating the rules |",
      "| `demo` |  |",
    );
    expect(skillProblems(empty).join("\n")).toContain("empty description");
  });

  it("fails provenance, licence, third-party rule or authority statements", () => {
    for (const [mutate, expected] of [
      [(text: string) => text.replaceAll("mattpocock/skills", "upstream"), "missing provenance"],
      [
        (text: string) => text.replace("LICENSE-mattpocock-skills.txt", "LICENSE"),
        "missing provenance",
      ],
      [
        (text: string) => text.replace(/third-party skills are reviewed/gi, "everything"),
        "third-party skill review rule",
      ],
      [
        (text: string) => text.replace("`AGENTS.md` is authoritative", ""),
        "AGENTS.md is authoritative",
      ],
    ] as const) {
      const input = { ...base(), readmeText: mutate(validReadme()) };
      expect(skillProblems(input).join("\n")).toContain(expected);
    }
    expect(skillProblems({ ...base(), licenseExists: false }).join("\n")).toContain(
      "missing licence text",
    );
  });
});

describe("relative and skill pointers", () => {
  it("resolves relative links and skill path references", () => {
    const files = new Map([
      ["AGENTS.md", "See [guide](docs/guide.md) and `.opencode/skills/verify/SKILL.md`."],
      [".opencode/skills/demo/SKILL.md", "See [next](next.md)."],
    ]);
    const known = new Set([
      "docs/guide.md",
      ".opencode/skills/verify/SKILL.md",
      ".opencode/skills/demo/next.md",
    ]);
    expect(pointerProblems({ files, exists: (path) => known.has(path) })).toEqual([]);
  });

  it("fails broken links, escaping links and missing skill pointers", () => {
    const files = new Map([
      [
        "AGENTS.md",
        "See [missing](docs/missing.md), [escape](../outside.md), `.opencode/skills/ghost/SKILL.md`.",
      ],
    ]);
    const issues = pointerProblems({ files, exists: () => false }).join("\n");
    expect(issues).toContain("broken link docs/missing.md");
    expect(issues).toContain("link escapes the repository (../outside.md)");
    expect(issues).toContain("broken skill pointer .opencode/skills/ghost/SKILL.md");
  });
});
