/**
 * GitHub CLI validators for the agent shell guard.
 * Shared file/path and token-exposure checks used by the command policy.
 */
import {
  fail,
  isSecretToken,
  parseLongOption,
  pass,
  pathTokenSafe,
} from "./agent-shell-common.mjs";

function ghPathOptionProblem(value, root, flag) {
  if (value === undefined || value === null) return fail("path", `gh ${flag} needs a path`);
  const problem = pathTokenSafe(value, root);
  return problem ? fail("path", problem) : null;
}

function checkGhArgs(rest, root) {
  const tokens = [...rest];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === undefined) continue;
    if (isSecretToken(token)) return fail("secret", "sensitive path in gh arguments");
    const long = parseLongOption(token);
    if (long) {
      if (long.name === "--repo") {
        const value = long.hasValue ? long.value : tokens[index + 1];
        if (!long.hasValue) tokens[index + 1] = undefined;
        if (value !== "MajorJohnDoe/gridscalr")
          return fail("gh", "gh --repo may only target MajorJohnDoe/gridscalr");
      }
      if (["--body-file", "--file", "--template"].includes(long.name)) {
        let value = long.hasValue ? long.value : tokens[index + 1];
        if (!long.hasValue) tokens[index + 1] = undefined;
        const problem = ghPathOptionProblem(value, root, long.name);
        if (problem) return problem;
      }
      continue;
    }
    if (!token.startsWith("-") || token.startsWith("--") || token === "-") continue;
    const body = token.slice(1);
    for (let pos = 0; pos < body.length; pos += 1) {
      const flag = body[pos];
      if (flag === "=") break;
      if (flag !== "F" && flag !== "T") continue;
      const attached = body.slice(pos + 1);
      let value;
      if (attached) {
        value = attached.replace(/^=/, "");
        if (value.startsWith("=")) value = value.slice(1);
      } else {
        value = tokens[index + 1];
        tokens[index + 1] = undefined;
      }
      const problem = ghPathOptionProblem(value, root, `-${flag}`);
      if (problem) return problem;
      break;
    }
  }
  return null;
}

function hasGhShowTokenOption(rest) {
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === "-h" || token === "--hostname") {
      index += 1;
      continue;
    }
    const long = parseLongOption(token);
    if (long) {
      if (long.name === "--show-token") return true;
      continue;
    }
    if (!token.startsWith("-") || token.startsWith("--") || token === "-") continue;
    const body = token.slice(1);
    for (let pos = 0; pos < body.length; pos += 1) {
      const flag = body[pos];
      if (flag === "=") break;
      if (flag === "t") return true;
      if (flag === "h") break;
    }
  }
  return false;
}

export function checkGh(role, root, args) {
  const [command, subcommand] = args;
  if (!command) return fail("gh", "gh command is required");
  const pair = `${command} ${subcommand ?? ""}`.trim();
  const rest = args.slice(2);
  const readOnly = new Set([
    "pr view",
    "pr checks",
    "pr diff",
    "pr list",
    "pr status",
    "issue view",
    "issue list",
    "run list",
    "run view",
    "run watch",
    "auth status",
  ]);
  if (readOnly.has(pair)) {
    if (pair === "auth status" && hasGhShowTokenOption(rest)) {
      return fail("secret", "gh auth status --show-token is blocked");
    }
    return checkGhArgs(rest, root) ?? pass();
  }
  if (command === "auth" && subcommand === "token")
    return fail("secret", "printing GitHub tokens is blocked");
  if (command === "api")
    return fail("gh", "gh api bypasses the reviewed command surface and is blocked");
  if (command === "workflow") return fail("gh", "workflow dispatch is blocked");
  if (command === "release") return fail("release", "release commands are blocked");
  if (command === "pr" && subcommand === "review") {
    return fail(
      "role_denied",
      "no agent posts GitHub reviews; reviewer reports are conveyed by the conductor",
    );
  }
  if (command === "pr" && subcommand === "create") {
    if (role !== "worker" && role !== "conductor")
      return fail("role_denied", "reviewer cannot create pull requests");
    return checkGhArgs(rest, root) ?? pass();
  }
  if (command === "pr" && subcommand === "merge") {
    if (role !== "conductor")
      return fail("role_denied", "only the conductor may merge after the human gate");
    if (rest.includes("--admin")) return fail("gh", "gh pr merge --admin is blocked");
    return checkGhArgs(rest, root) ?? pass();
  }
  if (
    (command === "pr" && subcommand === "comment") ||
    (command === "issue" && ["comment", "edit"].includes(subcommand))
  ) {
    if (role !== "conductor")
      return fail("role_denied", "only the conductor may post comments or edit issues");
    return checkGhArgs(rest, root) ?? pass();
  }
  if (
    [
      "secret",
      "variable",
      "label",
      "repo",
      "config",
      "extension",
      "project",
      "codespace",
      "gist",
    ].includes(command)
  ) {
    return fail("gh", "GitHub settings and repository commands are human-only");
  }
  return fail("gh", `gh ${pair} is not in the shell allowlist`);
}
