/**
 * Role-aware shell policy for the GridScalr agent workflow.
 *
 * This is the pure implementation behind the OpenCode pre-execution hook and
 * the command-corpus tests. It is a defence-in-depth allowlist, not a security
 * boundary: allowed interpreters and npm scripts still run with host-user
 * authority, so the container recipe and separate GitHub identities are the
 * real isolation controls (docs/agent-security.md).
 */
import { ParseError, parseShellCommand } from "./agent-shell-parse.mjs";
import {
  KNOWN_AGENT_ROLES,
  checkRedirections,
  fail,
  isGitInternalPath,
  isSecretPath,
  pass,
  validateAssignment,
} from "./agent-shell-common.mjs";
import { checkCommand } from "./agent-shell-commands.mjs";

export {
  KNOWN_AGENT_ROLES,
  isGitInternalPath,
  isSafeEnvName,
  isSecretPath,
  isSensitivePath,
  normalizePath,
} from "./agent-shell-common.mjs";
export { parseShellCommand, ParseError, findEncodedPayloads } from "./agent-shell-parse.mjs";

export function roleForAgent(agent) {
  return KNOWN_AGENT_ROLES[String(agent).toLowerCase()] ?? null;
}

/** Evaluates one shell resource for a role. Never throws. */
export function evaluateShellCommand(command, { agent, root } = {}) {
  try {
    const role = roleForAgent(agent);
    if (!role) return fail("role", `agent role ${agent} is not permitted to use the shell`);
    if (typeof command !== "string" || !command.trim()) return fail("parse", "empty shell command");
    let parsed;
    try {
      parsed = parseShellCommand(command);
    } catch (error) {
      if (error instanceof ParseError) return fail("parse", error.message);
      throw error;
    }
    if (parsed.encoded.length > 0) {
      return fail("encoded", "base64-like encoded command content is not allowed");
    }
    for (const segment of parsed.segments) {
      for (const assignment of segment.assignments) {
        const problem = validateAssignment(assignment);
        if (problem) return fail("environment", problem);
      }
      const redirectionError = checkRedirections(segment.redirections);
      if (redirectionError) return redirectionError;
      const executable = segment.argv[0];
      if (!executable) return fail("parse", "empty command segment");
      if (executable.includes("/") || executable.includes("\\")) {
        return fail("command", `path-qualified executable ${executable} is not allowed`);
      }
      const result = checkCommand(
        role,
        root,
        executable,
        segment.argv.slice(1),
        segment.argExpansions.slice(1),
      );
      if (!result.allowed) return result;
    }
    return pass();
  } catch (error) {
    return fail(
      "error",
      `guard failed closed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function permissionDecision(event, options = {}) {
  try {
    if (!event || typeof event !== "object") return fail("event", "permission event is malformed");
    if (event.action === "shell") {
      if (!Array.isArray(event.resources) || event.resources.length === 0) {
        return fail("event", "shell permission has no command resource");
      }
      for (const resource of event.resources) {
        const result = evaluateShellCommand(resource, {
          agent: event.agent ?? "unknown",
          root: options.root,
        });
        if (!result.allowed) return result;
      }
      return pass();
    }
    if (["read", "edit", "write"].includes(event.action)) {
      for (const resource of event.resources ?? []) {
        if (isGitInternalPath(resource)) {
          return fail("git_write", "reading or editing .git internals is blocked");
        }
        if (isSecretPath(resource)) {
          return fail("secret", "reading or editing a sensitive file is blocked");
        }
      }
      if (event.action === "edit" && event.agent && roleForAgent(event.agent) === "reviewer") {
        return fail("role_denied", "reviewer is read-only");
      }
      return pass();
    }
    return pass();
  } catch (error) {
    return fail(
      "error",
      `guard failed closed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function evaluatePermissionEvent(event, options = {}) {
  return permissionDecision(event, options);
}

export function evaluateToolBeforeEvent(event, options = {}) {
  try {
    if (!event || typeof event !== "object" || typeof event.tool !== "string" || !event.tool) {
      return fail("event", "tool execution event is malformed");
    }
    if (event.tool !== "shell") return pass();
    const input = event.input;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return fail("shell", "shell tool call has no command input");
    }
    const command = input.command;
    if (typeof command !== "string" || !command.trim()) {
      return fail("shell", "shell tool call has no command string");
    }
    const agent = options.agent ?? event.agent;
    return evaluateShellCommand(command, { agent, root: options.root });
  } catch (error) {
    return fail(
      "error",
      `guard failed closed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function evaluateGitArgs(args = [], { agent = "worker", root } = {}) {
  try {
    const role = roleForAgent(agent);
    if (!role) return fail("role", `agent role ${agent} is not permitted to use git`);
    const result = checkCommand(
      role,
      root,
      "git",
      [...args],
      args.map(() => []),
    );
    return result;
  } catch (error) {
    return fail(
      "error",
      `guard failed closed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
