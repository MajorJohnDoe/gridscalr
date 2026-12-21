/**
 * Guards the agent workflow instructions and skills.
 *
 * Root AGENTS.md stays within its 150-250 line / 10-15 KB budget and keeps its
 * required pointers; the path-scoped AGENTS.md files stay concise; the three
 * agent files keep one model pin and their least-privilege permissions; the
 * compaction/no-subagent-depth baseline does not drift; every SKILL.md is
 * under 20 KB with a description; the skills README table matches the skill
 * directories and keeps provenance plus the third-party review rule; and
 * relative links / skill pointers resolve.
 *
 * Run with `npm run check:agents`. The pure rules are in `agent-rules.mjs` and
 * are covered by `tests/checkAgents.test.ts`.
 */
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PATH_AGENTS_FILES,
  REQUIRED_DOC_RULES,
  checkAgents,
  countLines,
  rootProblems,
  sizeProblems,
  ROOT_AGENTS_BUDGET,
  PATH_AGENTS_BUDGET,
} from "./agent-rules.mjs";

export {
  PATH_AGENTS_FILES,
  checkAgents,
  countLines,
  rootProblems,
  sizeProblems,
  ROOT_AGENTS_BUDGET,
  PATH_AGENTS_BUDGET,
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function repoPath(absolute) {
  return relative(root, absolute).split(sep).join("/");
}

async function collectSkillMarkdown(directory, files) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collectSkillMarkdown(path, files);
    else if (entry.name.endsWith(".md")) {
      files.set(repoPath(path), await readFile(path, "utf8"));
    }
  }
  return files;
}

export async function collectRepository() {
  const rootText = await readFile(resolve(root, "AGENTS.md"), "utf8");
  const pathAgents = new Map();
  for (const path of PATH_AGENTS_FILES) {
    const absolute = resolve(root, path);
    if (existsSync(absolute)) pathAgents.set(path, await readFile(absolute, "utf8"));
  }
  const configText = await readFile(resolve(root, ".opencode/opencode.json"), "utf8");
  const agentTexts = new Map();
  for (const path of [
    ".opencode/agents/conductor.md",
    ".opencode/agents/worker.md",
    ".opencode/agents/reviewer.md",
  ]) {
    agentTexts.set(path, await readFile(resolve(root, path), "utf8"));
  }
  const skillsDirectory = resolve(root, ".opencode/skills");
  const entries = await readdir(skillsDirectory, { withFileTypes: true });
  const skills = new Map();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillPath = resolve(skillsDirectory, entry.name, "SKILL.md");
    if (existsSync(skillPath)) {
      skills.set(entry.name, new Map([["SKILL.md", await readFile(skillPath, "utf8")]]));
    }
  }
  const readmeText = await readFile(resolve(skillsDirectory, "README.md"), "utf8");
  const markdownFiles = await collectSkillMarkdown(skillsDirectory, new Map());
  const licenseExists = existsSync(resolve(skillsDirectory, "LICENSE-mattpocock-skills.txt"));
  const docs = new Map();
  for (const rule of REQUIRED_DOC_RULES) {
    docs.set(rule.path, await readFile(resolve(root, rule.path), "utf8"));
  }
  return {
    rootText,
    pathAgents,
    configText,
    agentTexts,
    skills,
    readmeText,
    licenseExists,
    markdownFiles,
    docs,
    exists: (path) => existsSync(resolve(root, path)),
  };
}

async function main() {
  let result;
  try {
    result = checkAgents(await collectRepository());
  } catch (error) {
    console.error(`Agent rules check failed: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
  if (result.issues.length) {
    console.error(`Agent rules check failed with ${result.issues.length} problem(s):`);
    for (const issue of result.issues) console.error(`- ${issue}`);
    process.exit(1);
  }
  console.log(result.summary);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
