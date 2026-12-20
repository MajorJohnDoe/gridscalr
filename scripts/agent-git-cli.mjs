/**
 * Pure argument parsing for scripts/agent-git.mjs shared by the helper and the
 * OpenCode shell guard. The helper role is never read from the environment.
 */
export const AGENT_GIT_SCRIPT = "scripts/agent-git.mjs";

export function isAgentGitScript(script) {
  if (typeof script !== "string") return false;
  const normalized = script.replaceAll("\\", "/").replace(/^(?:\.\/)+/, "");
  return normalized === AGENT_GIT_SCRIPT || normalized.endsWith(`/${AGENT_GIT_SCRIPT}`);
}

export function parseAgentGitCli(argv) {
  let agent = "worker";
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

export function agentGitRoleProblem(expectedRole, argv) {
  let index = 0;
  while (index < argv.length) {
    const arg = argv[index];
    if (arg === "--agent") {
      const claimed = argv[index + 1] ?? "";
      if (claimed !== expectedRole) {
        return `agent-git --agent ${claimed || "(missing)"} does not match the active ${expectedRole} role`;
      }
      index += 2;
      continue;
    }
    if (arg.startsWith("--agent=")) {
      const claimed = arg.slice("--agent=".length);
      if (claimed !== expectedRole) {
        return `agent-git --agent ${claimed || "(missing)"} does not match the active ${expectedRole} role`;
      }
      index += 1;
      continue;
    }
    break;
  }
  return null;
}
