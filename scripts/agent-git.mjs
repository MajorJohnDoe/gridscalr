/**
 * Hardened Git wrapper for the worker role.
 *
 * Usage: node scripts/agent-git.mjs <git arguments>
 *
 * Applies the same role allowlist as the OpenCode shell guard, prepends
 * --no-pager and the safe configuration overrides, and supplies the hardened
 * environment. Use this instead of raw git when running from a shell that does
 * not have the OpenCode shell hook loaded.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { evaluateGitArgs } from "./agent-shell-policy.mjs";
import { hardenedGitArgs, hardenedGitEnv } from "./agent-git-hardening.mjs";
import { invokedDirectly } from "./scriptEntry.mjs";

const USAGE = `Usage: node scripts/agent-git.mjs <git arguments>

Runs git with --no-pager, core.fsmonitor=false, safe.bareRepository=explicit,
core.hooksPath=/dev/null and a non-interactive environment. The worker shell
allowlist is enforced before spawning git.`;

export function runAgentGit(args, { root = process.cwd(), env = process.env } = {}) {
  const decision = evaluateGitArgs(args, { agent: "worker", root });
  if (!decision.allowed) {
    return {
      code: 1,
      stdout: "",
      stderr: `agent-git blocked: ${decision.reason}\n`,
      blocked: true,
    };
  }
  const result = spawnSync("git", hardenedGitArgs(args), {
    cwd: root,
    env: hardenedGitEnv(env),
    encoding: "utf8",
    stdio: "inherit",
  });
  return { code: result.status ?? 1, stdout: "", stderr: "", blocked: false };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(USAGE);
    return;
  }
  if (args.length === 0) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  const result = runAgentGit(args, { root: resolve(process.cwd()) });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.blocked) process.exitCode = result.code;
  else process.exitCode = result.code;
}

if (invokedDirectly(import.meta.url)) main();
