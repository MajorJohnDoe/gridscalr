/**
 * Pure document rules for `npm run check:agents`: root AGENTS.md size and
 * pointers, concise path-scoped AGENTS.md files, SKILL.md sizes/descriptions,
 * the skills README table/provenance/licence and relative/skill link targets.
 */
import { agentPolicyProblems, frontmatterField, frontmatterOf } from "./agent-policy-rules.mjs";

/** Root AGENTS.md target: 150-250 lines and 10-15 KB. */
export const ROOT_AGENTS_BUDGET = Object.freeze({
  minLines: 150,
  maxLines: 250,
  minBytes: 10 * 1024,
  maxBytes: 15 * 1024,
});

/** Path-scoped AGENTS.md files stay concise and non-duplicative. */
export const PATH_AGENTS_BUDGET = Object.freeze({ maxLines: 80, maxBytes: 6 * 1024 });

export const PATH_AGENTS_FILES = Object.freeze([
  "src-tauri/AGENTS.md",
  "src/features/AGENTS.md",
  "tests/AGENTS.md",
  "scripts/AGENTS.md",
]);

/** Reference material the root file must keep one reachable pointer to. */
export const REQUIRED_ROOT_POINTERS = Object.freeze([
  "README.md",
  "docs/roadmap.md",
  "docs/plan/conductor-prompt.md",
  "docs/agent-security.md",
  "docs/architecture.md",
  "docs/project-file.md",
  "docs/testing.md",
  "docs/limitations.md",
  "docs/security-policy.md",
  "docs/releasing.md",
  "docs/plan/foundation-findings.md",
  "docs/evals/README.md",
  "docs/plan/agent-workflow-handover.md",
  "docs/shortcuts.md",
  ".opencode/skills/README.md",
  ...PATH_AGENTS_FILES,
]);

export const MAX_SKILL_BYTES = 20_000;
export const MAX_SKILL_DESCRIPTION_CHARS = 1024;

/**
 * Pointer targets that carry relocated root rules. Each entry proves both the
 * root pointer needles and the required content in the linked document, so a
 * backticked path cannot pass while the destination section is missing.
 */
export const REQUIRED_DOC_RULES = Object.freeze([
  Object.freeze({
    path: "docs/plan/conductor-prompt.md",
    rootNeedles: Object.freeze([
      "docs/plan/conductor-prompt.md",
      "#issue-labels-milestones-and-p3",
    ]),
    phrases: Object.freeze([
      "## Issue labels, milestones and P3",
      "Use type labels: `bug`, `enhancement`, `refactor`, `tech-debt`, `tooling`, `tests`, `post-release`, `dependencies`, `documentation`",
      "Use milestones for release scope, not priority labels.",
      "Only work that is actually planned for a release belongs in its milestone; everything else stays in the backlog.",
      "Archive old phases so the conductor reads only the current state",
    ]),
  }),
  Object.freeze({
    path: "docs/releasing.md",
    rootNeedles: Object.freeze(["docs/releasing.md"]),
    phrases: Object.freeze([
      "Deferred documentation is cleared before a release tag, or earlier when the user asks for a documentation pass.",
    ]),
  }),
]);

function collapseWhitespace(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

/** Proves root pointers resolve to the expected relocated rules in linked docs. */
export function requiredDocRuleProblems({ docs = new Map(), rootText = "" } = {}) {
  const issues = [];
  const docMap = docs instanceof Map ? docs : new Map(Object.entries(docs ?? {}));
  for (const rule of REQUIRED_DOC_RULES) {
    for (const needle of rule.rootNeedles) {
      if (!rootText.includes(needle)) {
        issues.push(`AGENTS.md: missing pointer needle ${needle} for ${rule.path}.`);
      }
    }
    const text = docMap.get(rule.path);
    if (typeof text !== "string") {
      issues.push(`${rule.path}: missing relocated-rules document.`);
      continue;
    }
    const normalized = collapseWhitespace(text);
    for (const phrase of rule.phrases) {
      if (!normalized.includes(collapseWhitespace(phrase))) {
        issues.push(`${rule.path}: missing relocated rule "${phrase}".`);
      }
    }
  }
  return issues;
}

/** Counts maintained lines; a trailing newline does not start another line. */
export function countLines(text) {
  if (!text) return 0;
  return text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

export function byteLength(text) {
  return new TextEncoder().encode(text).length;
}

/** Returns size violations for one document against a line/byte budget. */
export function sizeProblems(file, text, budget) {
  const issues = [];
  const lines = countLines(text);
  const bytes = byteLength(text);
  if (budget.minLines !== undefined && lines < budget.minLines) {
    issues.push(`${file}: ${lines} lines is below the minimum ${budget.minLines}.`);
  }
  if (budget.maxLines !== undefined && lines > budget.maxLines) {
    issues.push(`${file}: ${lines} lines exceeds the maximum ${budget.maxLines}.`);
  }
  if (budget.minBytes !== undefined && bytes < budget.minBytes) {
    issues.push(`${file}: ${bytes} bytes is below the minimum ${budget.minBytes}.`);
  }
  if (budget.maxBytes !== undefined && bytes > budget.maxBytes) {
    issues.push(`${file}: ${bytes} bytes exceeds the maximum ${budget.maxBytes}.`);
  }
  return issues;
}

/** Root AGENTS budget plus the required pointer list. */
export function rootProblems(text, pointers = REQUIRED_ROOT_POINTERS) {
  const issues = sizeProblems("AGENTS.md", text, ROOT_AGENTS_BUDGET);
  for (const pointer of pointers) {
    if (!text.includes(pointer)) issues.push(`AGENTS.md: missing required pointer ${pointer}.`);
  }
  return issues;
}

/** Parses the `| \`id\` | use it when |` rows of `.opencode/skills/README.md`. */
export function parseSkillsTable(readmeText) {
  const rows = new Map();
  const issues = [];
  for (const line of readmeText.split(/\r?\n/)) {
    const match = /^\|\s*`([a-z0-9-]+)`\s*\|\s*(.*?)\s*\|\s*$/.exec(line);
    if (!match) continue;
    const id = match[1];
    const description = match[2].trim();
    if (rows.has(id)) issues.push(`skills README: duplicate table row ${id}.`);
    if (!description) issues.push(`skills README: table row ${id} has an empty description.`);
    rows.set(id, description);
  }
  return { rows, issues };
}

/** Skill file sizes, descriptions, README table accuracy, provenance and licence. */
export function skillProblems({
  skills,
  readmeText,
  licenseExists,
  readmePath = ".opencode/skills/README.md",
}) {
  const issues = [];
  const skillMap = skills instanceof Map ? skills : new Map(Object.entries(skills ?? {}));
  for (const [id, files] of skillMap) {
    const skillText = files instanceof Map ? files.get("SKILL.md") : files?.["SKILL.md"];
    if (typeof skillText !== "string") {
      issues.push(`${readmePath}: skill ${id} has no SKILL.md.`);
      continue;
    }
    const bytes = byteLength(skillText);
    if (bytes >= MAX_SKILL_BYTES) {
      issues.push(
        `.opencode/skills/${id}/SKILL.md: ${bytes} bytes must stay under ${MAX_SKILL_BYTES}.`,
      );
    }
    const frontmatter = frontmatterOf(skillText);
    const description = frontmatterField(frontmatter, "description");
    if (!description) {
      issues.push(`.opencode/skills/${id}/SKILL.md: frontmatter description is missing.`);
    } else if (description.length > MAX_SKILL_DESCRIPTION_CHARS) {
      issues.push(
        `.opencode/skills/${id}/SKILL.md: description is ${description.length} chars (max ${MAX_SKILL_DESCRIPTION_CHARS}).`,
      );
    }
  }

  if (typeof readmeText !== "string" || !readmeText.trim()) {
    issues.push(`${readmePath}: missing skills README.`);
  } else {
    const { rows } = parseSkillsTable(readmeText);
    issues.push(...parseSkillsTable(readmeText).issues);
    for (const id of skillMap.keys()) {
      if (!rows.has(id)) issues.push(`${readmePath}: missing table row for skill ${id}.`);
    }
    for (const id of rows.keys()) {
      if (!skillMap.has(id)) issues.push(`${readmePath}: table row ${id} has no skill directory.`);
    }
    for (const needle of ["mattpocock/skills", "5863806", "MIT", "LICENSE-mattpocock-skills.txt"]) {
      if (!readmeText.includes(needle)) {
        issues.push(`${readmePath}: missing provenance reference ${needle}.`);
      }
    }
    if (!/third-party skills are reviewed/i.test(readmeText)) {
      issues.push(`${readmePath}: missing third-party skill review rule.`);
    }
    if (!readmeText.includes("`AGENTS.md` is authoritative")) {
      issues.push(`${readmePath}: must state that AGENTS.md is authoritative.`);
    }
  }
  if (!licenseExists) {
    issues.push(".opencode/skills/LICENSE-mattpocock-skills.txt: missing licence text.");
  }
  return issues;
}

function normalizeRelative(fromFile, target) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#") || target.startsWith("/")) {
    return null;
  }
  const clean = target.split("#")[0].split("?")[0].replace(/^<|>$/g, "");
  if (!clean) return null;
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    // keep the literal path when it is not URI-encoded
  }
  const parts = fromFile.includes("/")
    ? fromFile.slice(0, fromFile.lastIndexOf("/")).split("/")
    : [];
  for (const part of decoded.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/");
}

/** Relative Markdown links and `.opencode/skills/<id>/SKILL.md` references resolve. */
export function pointerProblems({ files, exists }) {
  const issues = [];
  const linkPattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const skillPattern = /\.opencode\/skills\/([a-z0-9-]+)\/SKILL\.md/g;
  for (const [file, text] of files instanceof Map ? files : new Map(Object.entries(files ?? {}))) {
    if (typeof text !== "string") continue;
    text.split(/\r?\n/).forEach((line, index) => {
      for (const match of line.matchAll(linkPattern)) {
        const target = match[1];
        if (/^(https?:|mailto:|#)/i.test(target)) continue;
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
        const resolved = normalizeRelative(file, target);
        if (!resolved) {
          issues.push(`${file}:${index + 1}: link escapes the repository (${target}).`);
        } else if (!exists(resolved)) {
          issues.push(`${file}:${index + 1}: broken link ${target} (${resolved}).`);
        }
      }
      for (const match of line.matchAll(skillPattern)) {
        const target = `.opencode/skills/${match[1]}/SKILL.md`;
        if (!exists(target)) {
          issues.push(`${file}:${index + 1}: broken skill pointer ${target}.`);
        }
      }
    });
  }
  return issues;
}

/** Path-scoped AGENTS.md files exist, stay concise and defer to root. */
export function pathAgentsProblems(pathAgents = new Map()) {
  const issues = [];
  for (const path of PATH_AGENTS_FILES) {
    const text = pathAgents instanceof Map ? pathAgents.get(path) : pathAgents?.[path];
    if (typeof text !== "string" || !text.trim()) {
      issues.push(`${path}: missing path-scoped AGENTS.md.`);
      continue;
    }
    issues.push(...sizeProblems(path, text, PATH_AGENTS_BUDGET));
    if (
      !text.includes("Root `AGENTS.md` is authoritative") &&
      !text.includes("AGENTS.md` is authoritative")
    ) {
      issues.push(`${path}: must state that root AGENTS.md is authoritative.`);
    }
  }
  return issues;
}

/** Runs every pure rule against collected repository content. */
export function checkAgents({
  rootText,
  pathAgents = new Map(),
  configText,
  agentTexts = new Map(),
  skills = new Map(),
  readmeText,
  licenseExists,
  markdownFiles = new Map(),
  docs = new Map(),
  exists,
}) {
  const issues = [];
  issues.push(...rootProblems(rootText));
  issues.push(...pathAgentsProblems(pathAgents));
  issues.push(...requiredDocRuleProblems({ docs, rootText }));
  issues.push(...agentPolicyProblems({ configText, agentTexts }));
  issues.push(
    ...skillProblems({
      skills,
      readmeText,
      licenseExists,
      readmePath: ".opencode/skills/README.md",
    }),
  );
  const files = new Map();
  if (typeof rootText === "string") files.set("AGENTS.md", rootText);
  for (const [path, text] of pathAgents instanceof Map
    ? pathAgents
    : new Map(Object.entries(pathAgents ?? {}))) {
    if (typeof text === "string") files.set(path, text);
  }
  for (const [path, text] of markdownFiles instanceof Map
    ? markdownFiles
    : new Map(Object.entries(markdownFiles ?? {}))) {
    if (typeof text === "string") files.set(path, text);
  }
  issues.push(...pointerProblems({ files, exists: exists ?? (() => true) }));
  const agentCount =
    agentTexts instanceof Map ? agentTexts.size : Object.keys(agentTexts ?? {}).length;
  const rootSize =
    typeof rootText === "string"
      ? `${countLines(rootText)} lines, ${byteLength(rootText)} bytes`
      : "missing";
  return {
    issues,
    summary: `Agent rules check passed: root AGENTS.md ${rootSize}; ${agentCount} agent pins checked, ${skills?.size ?? 0} skill(s), ${files.size} pointer file(s).`,
  };
}
