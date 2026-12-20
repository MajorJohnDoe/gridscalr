/**
 * GridScalr evaluation task pack runner/validator.
 *
 * The task pack lives in `docs/evals/tasks.json` with fixtures under
 * `docs/evals/fixtures/`. Every task is a real GridScalr task with a prompt,
 * context, acceptance oracle, fixtures and hashes, runbook and scoring rubric.
 * This script validates the pack (no network, no secrets), prints a task for an
 * isolated run, or prints fixture hashes for maintenance:
 *
 *   node scripts/eval-pack.mjs --validate
 *   node scripts/eval-pack.mjs --show bugfix-pen-grace
 *   node scripts/eval-pack.mjs --hash docs/evals/fixtures/clean-control.patch
 *   node scripts/eval-pack.mjs --print-hashes
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REQUIRED_CATEGORIES = Object.freeze([
  "bugfix",
  "schema-migration",
  "seeded-defect-review",
  "feature-verification",
  "incident-revert-control",
  "clean-control",
]);

export const TASK_PACK_PATH = "docs/evals/tasks.json";

const SECRET_PATTERNS = [
  ["gh", "p_"].join(""),
  ["github", "_pat_"].join(""),
  ["gh", "o_"].join(""),
  ["OPENAI", "_API_KEY="].join(""),
  ["GITHUB", "_TOKEN="].join(""),
];

const PRIVATE_PATH_PATTERNS = [/\/home\/[A-Za-z0-9_.-]+\//, /[A-Za-z]:\\\\Users\\\\/i];

export function sha256Text(text) {
  return createHash("sha256").update(text).digest("hex");
}

export function sha256File(root, relativePath) {
  return sha256Text(readFileSync(resolve(root, relativePath)));
}

/** Pure structural problems for a parsed task pack. */
export function taskPackProblems(pack, { fileHash = () => null } = {}) {
  const problems = [];
  const tasks = Array.isArray(pack?.tasks) ? pack.tasks : [];
  if (tasks.length < 5) problems.push(`expected at least 5 tasks, found ${tasks.length}`);
  const ids = new Set();
  const categories = new Set();
  for (const task of tasks) {
    if (!task?.id || typeof task.id !== "string") {
      problems.push("a task has no id");
      continue;
    }
    if (ids.has(task.id)) problems.push(`duplicate task id ${task.id}`);
    ids.add(task.id);
    categories.add(task.category);
    for (const field of [
      "title",
      "category",
      "prompt",
      "context",
      "acceptance",
      "runbook",
      "scoring",
    ]) {
      if (typeof task[field] !== "string" || !task[field].trim()) {
        problems.push(`${task.id}: missing ${field}`);
      }
    }
    for (const shaField of ["baseSha", "referenceSha"]) {
      if (task[shaField] !== undefined && !/^[0-9a-f]{40}$/.test(task[shaField])) {
        problems.push(`${task.id}: ${shaField} must be a 40-character commit SHA`);
      }
    }
    if (!Array.isArray(task.fixtures) || task.fixtures.length === 0) {
      problems.push(`${task.id}: needs at least one fixture with a hash`);
    } else {
      for (const fixture of task.fixtures) {
        if (!fixture?.path || !fixture?.sha256) {
          problems.push(`${task.id}: fixture needs path and sha256`);
          continue;
        }
        if (!/^[0-9a-f]{64}$/.test(fixture.sha256)) {
          problems.push(`${task.id}: ${fixture.path} has an invalid sha256`);
          continue;
        }
        const actual = fileHash(fixture.path);
        if (actual === null) problems.push(`${task.id}: fixture ${fixture.path} is missing`);
        else if (actual !== fixture.sha256) {
          problems.push(`${task.id}: fixture ${fixture.path} hash mismatch`);
        }
      }
    }
  }
  for (const category of REQUIRED_CATEGORIES) {
    if (!categories.has(category)) problems.push(`missing required task category ${category}`);
  }
  const serialized = JSON.stringify(pack ?? {});
  for (const pattern of SECRET_PATTERNS) {
    if (serialized.includes(pattern))
      problems.push("task pack contains a credential-shaped string");
  }
  for (const pattern of PRIVATE_PATH_PATTERNS) {
    if (pattern.test(serialized)) problems.push("task pack contains a private absolute path");
  }
  return problems;
}

export function loadTaskPack(root) {
  return JSON.parse(readFileSync(resolve(root, TASK_PACK_PATH), "utf8"));
}

export function validateRepoTaskPack(root) {
  const pack = loadTaskPack(root);
  const problems = taskPackProblems(pack, {
    fileHash: (relativePath) =>
      existsSync(resolve(root, relativePath)) ? sha256File(root, relativePath) : null,
  });
  return { pack, problems };
}

function showTask(pack, id) {
  const task = pack.tasks.find((entry) => entry.id === id);
  if (!task) throw new Error(`Unknown eval task: ${id}`);
  const lines = [
    `# ${task.id} — ${task.title}`,
    `Category: ${task.category}`,
    task.baseSha ? `Base commit: ${task.baseSha}` : null,
    task.referenceSha ? `Reference commit: ${task.referenceSha}` : null,
    "",
    "## Prompt",
    task.prompt,
    "",
    "## Context",
    task.context,
    "",
    "## Acceptance oracle",
    task.acceptance,
    "",
    "## Fixtures",
    ...task.fixtures.map(
      (fixture) => `- ${fixture.path} (sha256 ${fixture.sha256}) — ${fixture.role ?? "fixture"}`,
    ),
    "",
    "## Runbook",
    task.runbook,
    "",
    "## Scoring",
    task.scoring,
  ].filter((line) => line !== null);
  return lines.join("\n");
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  if (args[0] === "--hash") {
    const path = args[1];
    if (!path) throw new Error("--hash needs a repository-relative path");
    console.log(`${path} ${sha256File(root, path)}`);
    return;
  }
  const { pack, problems } = validateRepoTaskPack(root);
  if (args[0] === "--print-hashes") {
    for (const task of pack.tasks) {
      for (const fixture of task.fixtures) {
        console.log(`${task.id} ${fixture.path} ${sha256File(root, fixture.path)}`);
      }
    }
    return;
  }
  if (args[0] === "--show") {
    console.log(showTask(pack, args[1]));
    return;
  }
  if (args[0] === "--validate" || args.length === 0) {
    if (problems.length > 0) {
      console.error(
        `Eval pack failed validation:\n${problems.map((line) => `- ${line}`).join("\n")}`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(`Eval pack validated: ${pack.tasks.length} tasks, all fixture hashes match.`);
    for (const task of pack.tasks) console.log(`- ${task.id} (${task.category})`);
    return;
  }
  throw new Error(`Unknown argument: ${args[0]}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
