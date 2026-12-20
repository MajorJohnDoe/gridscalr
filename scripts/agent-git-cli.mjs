/**
 * Pure argument parsing for scripts/agent-git.mjs shared by the helper and the
 * OpenCode shell guard. The helper role is never read from the environment.
 */
import { posix } from "node:path";

export const AGENT_GIT_SCRIPT = "scripts/agent-git.mjs";

export function isAgentGitScript(script, root) {
  if (
    typeof script !== "string" ||
    !script ||
    script.includes("\0") ||
    script.includes("\n") ||
    script.includes("\r")
  ) {
    return false;
  }
  const normalized = script.replaceAll("\\", "/");
  if (normalized.startsWith("~") || /[*?[\]]/.test(normalized)) return false;
  const base =
    typeof root === "string" && root ? root.replaceAll("\\", "/").replace(/\/+$/, "") : "";
  if (base) {
    const candidate = /^(?:[A-Za-z]:)?\//.test(normalized)
      ? posix.normalize(normalized)
      : posix.normalize(`${base}/${normalized}`);
    return candidate === `${base}/${AGENT_GIT_SCRIPT}`;
  }
  if (/^(?:[A-Za-z]:)?\//.test(normalized)) return false;
  return posix.normalize(normalized) === AGENT_GIT_SCRIPT;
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
