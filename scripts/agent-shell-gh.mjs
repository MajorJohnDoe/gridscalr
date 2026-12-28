/**
 * GitHub CLI validators for the agent shell guard.
 * Shared file/path and token-exposure checks used by the command policy,
 * the conductor-only issue creation command, exact Release build dispatch,
 * failed CI run rerun and Windows artifact download exception.
 */
import {
  fail,
  isSecretToken,
  parseLongOption,
  pass,
  pathTokenSafe,
} from "./agent-shell-common.mjs";

const GRIDSCALR_REPO = "MajorJohnDoe/gridscalr";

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

function parseAllowedGhFlags(tokens, allowed) {
  const values = new Map();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (typeof token !== "string" || !token.startsWith("--")) {
      return { error: fail("gh", `unexpected gh argument ${token ?? ""}`) };
    }
    const long = parseLongOption(token);
    if (!long || !allowed.includes(long.name)) {
      return { error: fail("gh", `gh option ${long?.name ?? token} is not allowed`) };
    }
    if (values.has(long.name)) {
      return { error: fail("gh", `duplicate gh option ${long.name}`) };
    }
    const value = long.hasValue ? long.value : tokens[index + 1];
    if (!long.hasValue) index += 1;
    if (typeof value !== "string" || !value || value.startsWith("-")) {
      return { error: fail("gh", `gh option ${long.name} needs a value`) };
    }
    values.set(long.name, value);
  }
  return { values };
}

function checkExportDir(value, root) {
  const problem = pathTokenSafe(value, root);
  if (problem) return fail("path", problem);
  const hasControlCharacter = [...value].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f;
  });
  if (/[\\:<>"|]/.test(value) || hasControlCharacter) {
    return fail("path", `gh run download --dir ${value} must be a plain exports/ path`);
  }
  const segments = value.split("/");
  if (
    segments[0] !== "exports" ||
    segments.some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        segment.endsWith(".") ||
        segment !== segment.trim(),
    ) ||
    segments
      .slice(1)
      .some((segment) => /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment))
  ) {
    return fail("path", `gh run download --dir ${value} must stay inside exports/`);
  }
  return null;
}

function checkConductorIssueCreate(rest) {
  const parsed = parseAllowedGhFlags(rest, [
    "--title",
    "--body",
    "--body-file",
    "--label",
    "--repo",
  ]);
  if (parsed.error) return parsed.error;
  const title = parsed.values.get("--title");
  if (title === undefined || !title.trim()) {
    return fail("gh", "gh issue create requires a non-empty --title");
  }
  const body = parsed.values.get("--body");
  const bodyFile = parsed.values.get("--body-file");
  if ((body === undefined) === (bodyFile === undefined)) {
    return fail("gh", "gh issue create requires exactly one of --body or --body-file");
  }
  if (body !== undefined && !body.trim()) {
    return fail("gh", "gh issue create --body must not be empty");
  }
  const label = parsed.values.get("--label");
  if (label !== undefined && label.split(",").some((value) => !value.trim())) {
    return fail("gh", "gh issue create --label needs non-empty comma-separated values");
  }
  const repo = parsed.values.get("--repo");
  if (repo !== undefined && repo !== GRIDSCALR_REPO) {
    return fail("gh", "gh issue create --repo may only target MajorJohnDoe/gridscalr");
  }
  return pass();
}

function checkConductorWorkflowRun(rest) {
  const [workflow, ...flags] = rest;
  if (workflow !== "release.yml") {
    return fail("gh", "only the conductor may dispatch the release.yml workflow");
  }
  const parsed = parseAllowedGhFlags(flags, ["--ref", "--repo"]);
  if (parsed.error) return parsed.error;
  if (parsed.values.get("--ref") !== "main") {
    return fail("gh", "gh workflow run release.yml requires --ref main");
  }
  const repo = parsed.values.get("--repo");
  if (repo !== undefined && repo !== GRIDSCALR_REPO) {
    return fail("gh", "gh workflow run --repo may only target MajorJohnDoe/gridscalr");
  }
  return pass();
}

function checkConductorRunRerun(rest) {
  const [runId, ...flags] = rest;
  if (typeof runId !== "string" || !/^\d+$/.test(runId)) {
    return fail("gh", "gh run rerun requires a numeric run id");
  }
  const seen = new Set();
  for (let index = 0; index < flags.length; index += 1) {
    const token = flags[index];
    if (typeof token !== "string" || !token.startsWith("--")) {
      return fail("gh", `unexpected gh argument ${token ?? ""}`);
    }
    const long = parseLongOption(token);
    if (!long || !["--failed", "--repo"].includes(long.name)) {
      return fail("gh", `gh option ${long?.name ?? token} is not allowed`);
    }
    if (long.hasValue) {
      return fail("gh", `gh run rerun ${long.name} does not accept an attached value`);
    }
    if (seen.has(long.name)) {
      return fail("gh", `duplicate gh option ${long.name}`);
    }
    seen.add(long.name);
    if (long.name === "--failed") continue;
    const value = flags[index + 1];
    index += 1;
    if (typeof value !== "string" || !value || value.startsWith("-")) {
      return fail("gh", "gh option --repo needs a value");
    }
    if (value !== GRIDSCALR_REPO) {
      return fail("gh", "gh run rerun --repo may only target MajorJohnDoe/gridscalr");
    }
  }
  return pass();
}

function checkConductorRunDownload(rest, root) {
  const [runId, ...flags] = rest;
  if (typeof runId !== "string" || !/^\d+$/.test(runId)) {
    return fail("gh", "gh run download requires a numeric run id");
  }
  const parsed = parseAllowedGhFlags(flags, ["--name", "--dir", "--repo"]);
  if (parsed.error) return parsed.error;
  if (parsed.values.get("--name") !== "gridscalr-windows") {
    return fail("gh", "gh run download may only fetch the gridscalr-windows artifact");
  }
  const dir = parsed.values.get("--dir");
  if (dir === undefined) {
    return fail("gh", "gh run download requires --dir exports or exports/<label>");
  }
  const dirProblem = checkExportDir(dir, root);
  if (dirProblem) return dirProblem;
  const repo = parsed.values.get("--repo");
  if (repo !== undefined && repo !== GRIDSCALR_REPO) {
    return fail("gh", "gh run download --repo may only target MajorJohnDoe/gridscalr");
  }
  return pass();
}

export function checkGh(role, root, args) {
  const [command, subcommand] = args;
  if (!command) return fail("gh", "gh command is required");
  const pair = `${command} ${subcommand ?? ""}`.trim();
  const rest = args.slice(2);
  if (command === "workflow") {
    if (subcommand !== "run") {
      return fail("gh", "gh workflow is limited to the conductor's release.yml dispatch");
    }
    if (role !== "conductor") {
      return fail("role_denied", "only the conductor may dispatch release.yml on owner request");
    }
    return checkGhArgs([...rest], root) ?? checkConductorWorkflowRun(rest);
  }
  if (command === "run" && subcommand === "rerun") {
    if (role !== "conductor") {
      return fail("role_denied", "only the conductor may rerun failed CI runs");
    }
    return checkGhArgs([...rest], root) ?? checkConductorRunRerun(rest);
  }
  if (command === "run" && subcommand === "download") {
    if (role !== "conductor") {
      return fail(
        "role_denied",
        "only the conductor may download the release artifact on owner request",
      );
    }
    return checkGhArgs([...rest], root) ?? checkConductorRunDownload(rest, root);
  }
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
  if (command === "issue" && subcommand === "create") {
    if (role !== "conductor") {
      return fail("role_denied", "only the conductor may create GitHub issues");
    }
    return checkGhArgs([...rest], root) ?? checkConductorIssueCreate(rest);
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
