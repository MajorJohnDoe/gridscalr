/**
 * Hardened Git wrapper for the agent roles.
 *
 * Usage: node scripts/agent-git.mjs [--agent <role>] <git arguments>
 *
 * Applies the same role allowlist as the OpenCode shell guard, prepends
 * --no-pager and the safe configuration overrides, and supplies the hardened
 * environment. The default role is worker; pass --agent conductor or
 * --agent reviewer explicitly so role checks stay fail-closed.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { evaluateGitArgs } from "./agent-shell-policy.mjs";
import { hardenedGitArgs, hardenedGitEnv } from "./agent-git-hardening.mjs";
import { invokedDirectly } from "./scriptEntry.mjs";

const USAGE = `Usage: node scripts/agent-git.mjs [--agent <role>] <git arguments>

Roles: worker (default), conductor, reviewer.

Runs git with --no-pager, core.fsmonitor=false, safe.bareRepository=explicit,
core.hooksPath=/dev/null and a non-interactive environment. The selected role's
shell allowlist is enforced before spawning git.`;

export function parseAgentGitCli(argv, env = process.env) {
  let agent = env.GRIDSCALR_AGENT_ROLE ?? "worker";
  let index = 0;
  while (index < argv.length) {
    const arg = argv[index];
    if (arg === "--agent") {
      agent = argv[index + 1] ?? "";
      index += 2;
      continue;
    }
    if (arg.startsWith("--agent=")) {
      agent = arg.slice("--agent=".length);
      index += 1;
      continue;
    }
    break;
  }
  return { agent, args: argv.slice(index) };
}

export function runAgentGit(
  args,
  { root = process.cwd(), env = process.env, agent = "worker" } = {},
) {
  const decision = evaluateGitArgs(args, { agent, root });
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
  const parsed = parseAgentGitCli(process.argv.slice(2));
  const args = parsed.args;
  if (args.includes("--help") || args.includes("-h")) {
    console.log(USAGE);
    return;
  }
  if (args.length === 0) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  const result = runAgentGit(args, { root: resolve(process.cwd()), agent: parsed.agent });
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.blocked) process.exitCode = result.code;
  else process.exitCode = result.code;
}

if (invokedDirectly(import.meta.url)) main();
