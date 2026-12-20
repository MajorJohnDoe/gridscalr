/**
 * Read-only agent-workflow metrics CLI.
 *
 * `buildMetricsReport(input)` and the parsers live in `workflow-metrics-rules.mjs`
 * and are re-exported here. The CLI either reads `--input <json>` (no network,
 * used by tests) or collects read-only data from `gh` list/view commands and
 * local `git show`/`git log`. It never writes to GitHub, needs no secrets for
 * the `--input` path and marks local-only fields (worker context, compactions)
 * explicitly as unavailable.
 */
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { invokedDirectly } from "./scriptEntry.mjs";
import {
  buildMetricsReport,
  classifyRunLane,
  formatMetricsReport,
  textSize,
} from "./workflow-metrics-rules.mjs";

export {
  buildMetricsReport,
  classifyRunLane,
  countReverts,
  formatMetricsReport,
  LOCAL_ONLY_FIELDS,
  parseVerdictComment,
  percentile,
  summarizePulls,
  summarizeRuns,
  textSize,
} from "./workflow-metrics-rules.mjs";

const USAGE = `Usage: node scripts/workflow-metrics.mjs [options]

  --input <file>    Read a normalized JSON fixture instead of calling gh/git (no network).
  --json            Print JSON instead of the readable summary.
  --since <ISO>     Collection window start (default: 30 days ago).
  --base <ref>      Git ref for AGENTS.md size and revert subjects (default: HEAD).
  --limit <n>       CI runs to collect (default 50).
  --pr-limit <n>    Merged pull requests to collect (default 30).
  --repo <owner/repo> Repository for read-only gh queries (default MajorJohnDoe/gridscalr).
  --help            Show this help.

Collection uses only read-only gh list/view and local git show/log; it never
writes to GitHub and the --input path needs no credentials.`;

function parseArguments(argv) {
  const options = {
    repo: "MajorJohnDoe/gridscalr",
    limit: 50,
    prLimit: 30,
    base: "HEAD",
    since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help") options.help = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--input") options.input = argv[++index];
    else if (arg.startsWith("--input=")) options.input = arg.slice("--input=".length);
    else if (arg === "--since") options.since = argv[++index];
    else if (arg === "--base") options.base = argv[++index];
    else if (arg === "--repo") options.repo = argv[++index];
    else if (arg === "--limit") options.limit = Number(argv[++index]);
    else if (arg === "--pr-limit") options.prLimit = Number(argv[++index]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

const execFileAsync = promisify(execFile);

function gh(args) {
  return execFileSync("gh", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function ghAsync(args) {
  const { stdout } = await execFileAsync("gh", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout;
}

async function mapConcurrently(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function collect(options) {
  const runJson = JSON.parse(
    gh([
      "run",
      "list",
      "--repo",
      options.repo,
      "--workflow",
      "CI",
      "--limit",
      String(options.limit),
      "--json",
      "databaseId,event,headBranch,headSha,conclusion,status,createdAt,updatedAt",
    ]),
  );
  const completed = runJson.filter(
    (run) => run.status === "completed" && Date.parse(run.createdAt) >= Date.parse(options.since),
  );
  const ciRuns = await mapConcurrently(completed, 8, async (run) => {
    let lane;
    try {
      const payload = JSON.parse(
        await ghAsync([
          "run",
          "view",
          String(run.databaseId),
          "--repo",
          options.repo,
          "--json",
          "jobs",
        ]),
      );
      // The required check is an aggregator over the guards, browser shard and
      // performance jobs; classify from all jobs so a full-lane shard is not
      // misread as a fast run.
      lane = classifyRunLane(payload.jobs ?? []);
    } catch {
      lane = "fast";
    }
    return {
      id: run.databaseId,
      lane,
      conclusion: run.conclusion,
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
      headBranch: run.headBranch,
      event: run.event,
    };
  });
  const prJson = JSON.parse(
    gh([
      "pr",
      "list",
      "--repo",
      options.repo,
      "--state",
      "merged",
      "--limit",
      String(options.prLimit),
      "--json",
      "number,title,createdAt,mergedAt,additions,deletions,changedFiles,headRefName,headRefOid,reviews,comments",
    ]),
  );
  const pulls = prJson.filter(
    (pull) => pull.mergedAt && Date.parse(pull.mergedAt) >= Date.parse(options.since),
  );
  const commitSubjects = git(["log", `--since=${options.since}`, "--format=%s", options.base])
    .split(/\r?\n/)
    .filter(Boolean);
  const agentsText = git(["show", `${options.base}:AGENTS.md`]);
  return { ciRuns, pulls, commitSubjects, agents: textSize(agentsText) };
}

async function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }
  try {
    let report;
    if (options.input) {
      report = buildMetricsReport(JSON.parse(readFileSync(options.input, "utf8")));
    } else {
      report = buildMetricsReport(await collect(options));
    }
    console.log(options.json ? JSON.stringify(report, null, 2) : formatMetricsReport(report));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (invokedDirectly(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack : error);
    process.exitCode = 1;
  });
}
