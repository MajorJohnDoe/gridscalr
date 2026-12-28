/**
 * Pure model-pin and permissions baseline rules for `npm run check:agents`.
 *
 * The three agent files run on the same explicit model pin, the worker cannot
 * spawn subagents or merge, the reviewer is read-only, and the conductor stays
 * the only merge-intended role. `.opencode/opencode.json` keeps its fail-closed
 * shell allowlist, hard-deny policies, compaction baseline and no subagent
 * depth drift. `tests/checkAgents.test.ts` proves each failure.
 */

export const MODEL_PIN = "opencode-go/deepseek-v4.1-flash";

const AGENT_PATHS = Object.freeze([
  ".opencode/agents/conductor.md",
  ".opencode/agents/worker.md",
  ".opencode/agents/reviewer.md",
]);

export function frontmatterOf(text) {
  return /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
}

export function frontmatterField(frontmatter, key) {
  const match = new RegExp(`^${key}:\\s*(.*)$`, "m").exec(frontmatter);
  return match
    ? match[1]
        .trim()
        .replace(/^"(.*)"$/, "$1")
        .replace(/^'(.*)'$/, "$1")
    : "";
}

function parseAgentRules(frontmatter) {
  const rules = [];
  let current = null;
  for (const line of frontmatter.split(/\r?\n/)) {
    const action = /^\s*-\s*action:\s*"?([^"]+)"?\s*$/.exec(line);
    const resource = /^\s*resource:\s*"?([^"]+)"?\s*$/.exec(line);
    const effect = /^\s*effect:\s*"?([^"]+)"?\s*$/.exec(line);
    if (action) {
      if (current?.action && current.resource && current.effect) rules.push(current);
      current = { action: action[1] };
    } else if (resource && current) current.resource = resource[1];
    else if (effect && current) current.effect = effect[1];
  }
  if (current?.action && current.resource && current.effect) rules.push(current);
  return rules;
}

function hasRule(rules, action, resource, effect) {
  return rules.some(
    (rule) => rule.action === action && rule.resource === resource && rule.effect === effect,
  );
}

/** Parses one agent frontmatter into its model, mode and permission rules. */
export function parseAgent(text) {
  const frontmatter = frontmatterOf(text);
  return {
    model: frontmatterField(frontmatter, "model"),
    mode: frontmatterField(frontmatter, "mode"),
    rules: parseAgentRules(frontmatter),
  };
}

/**
 * Model-pin parity, no-subagent-depth drift and the permissions baseline.
 * `agentTexts` is a Map or record of the three `.opencode/agents/*.md` files.
 */
export function agentPolicyProblems({
  configText,
  configPath = ".opencode/opencode.json",
  agentTexts = new Map(),
}) {
  const issues = [];
  const getText = (path) => (agentTexts instanceof Map ? agentTexts.get(path) : agentTexts?.[path]);

  for (const path of AGENT_PATHS) {
    const text = getText(path);
    if (typeof text !== "string" || !text.trim()) {
      issues.push(`${path}: missing agent file.`);
      continue;
    }
    if (/subagent_depth/.test(text)) {
      issues.push(`${path}: subagent_depth drift is not allowed.`);
    }
  }

  let config = null;
  if (typeof configText !== "string") {
    issues.push(`${configPath}: missing configuration.`);
  } else {
    try {
      config = JSON.parse(configText);
    } catch (error) {
      issues.push(`${configPath}: invalid JSON (${error.message}).`);
    }
    if (/subagent_depth/.test(configText)) {
      issues.push(`${configPath}: subagent_depth drift is not allowed.`);
    }
  }

  const agents = new Map();
  for (const path of AGENT_PATHS) {
    const text = getText(path);
    if (typeof text === "string") agents.set(path, parseAgent(text));
  }
  for (const [path, agent] of agents) {
    if (!agent.model) issues.push(`${path}: missing model pin.`);
    else {
      if (agent.model !== MODEL_PIN) {
        issues.push(`${path}: model pin mismatch (${agent.model}, expected ${MODEL_PIN}).`);
      }
      if (agent.model.includes("#")) {
        issues.push(`${path}: model pin must not carry an uncommitted #effort variant.`);
      }
    }
  }
  const models = new Set([...agents.values()].map((agent) => agent.model).filter(Boolean));
  if (models.size > 1) issues.push("model pin mismatch across agent files.");
  if (agents.get(".opencode/agents/conductor.md")?.mode !== "primary") {
    issues.push(".opencode/agents/conductor.md: conductor must stay mode: primary.");
  }
  for (const path of [".opencode/agents/worker.md", ".opencode/agents/reviewer.md"]) {
    if (agents.has(path) && agents.get(path)?.mode !== "subagent") {
      issues.push(`${path}: role must stay mode: subagent.`);
    }
  }

  if (config) {
    if (config.default_agent !== "conductor") {
      issues.push(`${configPath}: default_agent must stay conductor.`);
    }
    if (
      config.compaction?.auto !== true ||
      config.compaction?.background !== true ||
      config.compaction?.buffer !== "55%" ||
      config.compaction?.keep?.tokens !== 30000
    ) {
      issues.push(`${configPath}: compaction baseline (55%, keep 30000) changed.`);
    }
    if (config.experimental !== undefined) {
      issues.push(`${configPath}: experimental config drift is not allowed.`);
    }
    const permissions = Array.isArray(config.permissions) ? config.permissions : [];
    const shellRules = permissions.filter((rule) => rule.action === "shell");
    if (!shellRules[0] || shellRules[0].resource !== "*" || shellRules[0].effect !== "deny") {
      issues.push(`${configPath}: shell allowlist must start with a deny * rule.`);
    }
    for (const command of ["gh issue create", "gh run rerun"]) {
      const pattern = new RegExp(`^${command}(?: |$)`);
      if (
        shellRules.some(
          (rule) => rule.effect === "allow" && pattern.test(String(rule.resource ?? "")),
        )
      ) {
        issues.push(`${configPath}: ${command} must stay out of the common allowlist.`);
      }
    }
    const policies = Array.isArray(config.policies) ? config.policies : [];
    if (
      !policies.length ||
      policies.some((rule) => rule.action !== "tool.use" || rule.effect !== "deny")
    ) {
      issues.push(`${configPath}: policies must be hard-deny tool.use rules.`);
    }
    const policyResources = policies.map((rule) => rule.resource);
    for (const resource of [
      "shell:git push origin main*",
      "shell:git tag*",
      "shell:git merge",
      "shell:git merge --ff *",
      "shell:git merge *--no-ff*",
      "shell:git merge *--squash*",
      "shell:git merge *--continue*",
      "shell:git merge *--abort*",
      "shell:gh api*",
      "shell:gh workflow view*",
      "shell:gh workflow list*",
      "shell:gh workflow disable*",
      "shell:gh workflow enable*",
      "shell:gh release*",
      "edit:.git/*",
      "read:*/.ssh/*",
      "read:*.env",
    ]) {
      if (!policyResources.includes(resource)) {
        issues.push(`${configPath}: missing hard-deny policy ${resource}.`);
      }
    }
    for (const resource of ["shell:git merge*", "shell:git merge *", "shell:git merge --ff*"]) {
      if (policyResources.includes(resource)) {
        issues.push(
          `${configPath}: generic merge hard-deny ${resource} would block the conductor fast-forward.`,
        );
      }
    }
    for (const resource of ["shell:gh workflow*", "shell:gh workflow run*"]) {
      if (policyResources.includes(resource)) {
        issues.push(
          `${configPath}: generic workflow hard-deny ${resource} would block the conductor Release build dispatch.`,
        );
      }
    }
    for (const resource of ["shell:gh issue create*", "shell:gh issue*"]) {
      if (policyResources.includes(resource)) {
        issues.push(
          `${configPath}: generic issue hard-deny ${resource} would block the conductor issue creation.`,
        );
      }
    }
  }

  const conductor = agents.get(".opencode/agents/conductor.md");
  if (conductor) {
    const { rules } = conductor;
    if (!hasRule(rules, "edit", "*", "deny")) {
      issues.push("conductor: edit * must stay denied.");
    }
    for (const resource of ["docs/*", "README.md", "AGENTS.md"]) {
      if (!hasRule(rules, "edit", resource, "allow")) {
        issues.push(`conductor: edit allow missing for ${resource}.`);
      }
    }
    if (
      rules.some(
        (rule) =>
          rule.action === "edit" &&
          rule.effect === "allow" &&
          !["docs/*", "README.md", "AGENTS.md"].includes(rule.resource),
      )
    ) {
      issues.push("conductor: edit allow outside docs/, README.md and AGENTS.md.");
    }
    if (!hasRule(rules, "subagent", "*", "deny")) {
      issues.push("conductor: subagent * must stay denied.");
    }
    for (const resource of rules
      .filter((rule) => rule.action === "subagent" && rule.effect === "allow")
      .map((rule) => rule.resource)) {
      if (!["worker", "reviewer", "explore"].includes(resource)) {
        issues.push(`conductor: unexpected subagent allow ${resource}.`);
      }
    }
    if (!hasRule(rules, "shell", "gh pr merge *", "allow")) {
      issues.push("conductor: must be the only role allowed to merge.");
    }
    if (!hasRule(rules, "shell", "gh issue create *", "allow")) {
      issues.push("conductor: gh issue create allow is missing.");
    }
    if (!hasRule(rules, "shell", "git merge *", "deny")) {
      issues.push("conductor: git merge * must stay denied.");
    }
    if (!hasRule(rules, "shell", "git merge --ff-only origin/main", "allow")) {
      issues.push("conductor: exact git merge --ff-only origin/main allow is missing.");
    }
    const mergeDeny = rules.findIndex(
      (rule) =>
        rule.action === "shell" && rule.resource === "git merge *" && rule.effect === "deny",
    );
    const mergeAllow = rules.findIndex(
      (rule) =>
        rule.action === "shell" &&
        rule.resource === "git merge --ff-only origin/main" &&
        rule.effect === "allow",
    );
    if (mergeDeny !== -1 && mergeAllow !== -1 && mergeAllow < mergeDeny) {
      issues.push("conductor: exact merge allow must follow the generic git merge * deny.");
    }
    if (!hasRule(rules, "shell", "gh workflow *", "deny")) {
      issues.push("conductor: gh workflow * must stay denied.");
    }
    if (!hasRule(rules, "shell", "gh workflow run release.yml*", "allow")) {
      issues.push("conductor: narrow Release build dispatch allow is missing.");
    }
    if (!hasRule(rules, "shell", "gh run download *", "allow")) {
      issues.push("conductor: narrow Release artifact download allow is missing.");
    }
    if (!hasRule(rules, "shell", "gh run rerun *", "allow")) {
      issues.push("conductor: gh run rerun allow is missing.");
    }
    const workflowDeny = rules.findIndex(
      (rule) =>
        rule.action === "shell" && rule.resource === "gh workflow *" && rule.effect === "deny",
    );
    const workflowAllow = rules.findIndex(
      (rule) =>
        rule.action === "shell" &&
        rule.resource === "gh workflow run release.yml*" &&
        rule.effect === "allow",
    );
    if (workflowDeny !== -1 && workflowAllow !== -1 && workflowAllow < workflowDeny) {
      issues.push(
        "conductor: narrow Release build dispatch allow must follow the gh workflow * deny.",
      );
    }
  }

  const worker = agents.get(".opencode/agents/worker.md");
  if (worker) {
    const { rules } = worker;
    if (!hasRule(rules, "subagent", "*", "deny")) {
      issues.push("worker: subagent * must stay denied.");
    }
    if (rules.some((rule) => rule.action === "subagent" && rule.effect === "allow")) {
      issues.push("worker: subagent allow rules are not allowed.");
    }
    if (!hasRule(rules, "question", "*", "deny")) {
      issues.push("worker: question * must stay denied.");
    }
    for (const resource of [
      "gh pr merge *",
      "gh pr comment *",
      "gh issue create *",
      "gh workflow *",
      "gh run download *",
      "gh run rerun *",
      "gh release *",
      "gh api *",
      "git tag *",
      "git merge *",
      "git push origin main*",
      "git worktree remove *",
      "git branch -D *",
    ]) {
      if (!hasRule(rules, "shell", resource, "deny")) {
        issues.push(`worker: missing shell deny ${resource}.`);
      }
    }
    const workerShell = rules.filter((rule) => rule.action === "shell" && rule.effect === "allow");
    if (workerShell.some((rule) => String(rule.resource ?? "").startsWith("gh issue create"))) {
      issues.push("worker: must not be allowed to create issues.");
    }
    if (workerShell.some((rule) => String(rule.resource ?? "").startsWith("gh run rerun"))) {
      issues.push("worker: must not be allowed to rerun CI runs.");
    }
    if (rules.some((rule) => rule.action === "edit" && rule.effect === "deny")) {
      issues.push("worker: protected paths must stay editable by an authorised Meta PR.");
    }
    if (hasRule(rules, "shell", "gh pr merge *", "allow")) {
      issues.push("worker: must not be allowed to merge.");
    }
    if (
      hasRule(rules, "shell", "git merge --ff-only origin/main", "allow") ||
      hasRule(rules, "shell", "git merge *", "allow")
    ) {
      issues.push("worker: must not be allowed to run git merge.");
    }
  }

  const reviewer = agents.get(".opencode/agents/reviewer.md");
  if (reviewer) {
    const { rules } = reviewer;
    if (
      !hasRule(rules, "edit", "*", "deny") ||
      rules.some((rule) => rule.action === "edit" && rule.effect === "allow")
    ) {
      issues.push("reviewer: must be read-only (edit denied).");
    }
    if (!hasRule(rules, "shell", "*", "deny")) {
      issues.push("reviewer: shell * must stay denied.");
    }
    if (
      rules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          /gh pr (?:merge|comment|review|create|edit)|gh issue (?:comment|edit|create)|git (?:push|commit|add)|npm |npx |node |cargo /.test(
            rule.resource,
          ),
      )
    ) {
      issues.push("reviewer: must not have write/comment/push/merge shell permissions.");
    }
    if (
      rules.some(
        (rule) =>
          rule.action === "shell" &&
          rule.effect === "allow" &&
          (rule.resource === "git merge --ff-only origin/main" || rule.resource === "git merge *"),
      )
    ) {
      issues.push("reviewer: must not be allowed to run git merge.");
    }
    for (const resource of ["gh workflow *", "gh run download *", "gh issue create *"]) {
      if (!hasRule(rules, "shell", resource, "deny")) {
        issues.push(`reviewer: missing shell deny ${resource}.`);
      }
    }
    if (!hasRule(rules, "shell", "gh run rerun *", "deny")) {
      issues.push("reviewer: missing shell deny gh run rerun *");
    }
  }
  return issues;
}
