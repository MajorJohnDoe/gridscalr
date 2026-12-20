/**
 * Git command validator for the agent shell guard.
 *
 * A linked worktree is protected by blocking explicit .git writes, config and
 * hook changes, tag/merge operations, force pushes and force worktree/branch
 * removal. Branch pushes are limited to explicit non-main branch refspecs on
 * the origin remote.
 */
import {
  checkGitConfigOverride,
  fail,
  isGitInternalPath,
  isOption,
  isSecretPath,
  pass,
  pathTokenSafe,
  safeBranch,
} from "./agent-shell-common.mjs";

const READ_ONLY = new Set([
  "status",
  "diff",
  "log",
  "show",
  "rev-parse",
  "merge-base",
  "ls-files",
  "blame",
  "grep",
  "describe",
  "range-diff",
]);

const BLOCKED = new Set([
  "tag",
  "merge",
  "rebase",
  "cherry-pick",
  "revert",
  "reset",
  "clean",
  "rm",
  "mv",
  "switch",
  "checkout",
  "stash",
  "filter-branch",
  "replace",
  "notes",
  "pull",
  "gc",
  "fsck",
  "submodule",
  "remote",
]);

function isForceFlag(value) {
  return (
    value === "-f" ||
    value === "--force" ||
    value.startsWith("--force=") ||
    value.startsWith("--force-with-lease") ||
    value.startsWith("--force-if-includes")
  );
}

export function checkGit(role, root, args) {
  let index = 0;
  while (index < args.length) {
    const arg = args[index];
    if (arg === "--no-pager" || arg === "-P") {
      index += 1;
      continue;
    }
    if (arg === "-c") {
      const problem = checkGitConfigOverride(args[index + 1] ?? "");
      if (problem) return fail("git_config", problem);
      index += 2;
      continue;
    }
    if (arg === "--version" || arg === "--help") {
      return index === args.length - 1 ? pass() : fail("git", "git --version takes no arguments");
    }
    if (isOption(arg)) return fail("git", `git global option ${arg} is not allowed`);
    break;
  }
  const subcommand = args[index];
  if (!subcommand) return fail("git", "git subcommand is required");
  const rest = args.slice(index + 1);
  for (const token of rest) {
    if (isGitInternalPath(token)) return fail("git_write", "explicit .git access is blocked");
  }
  if (subcommand === "tag") return fail("tag", "creating or changing git tags is blocked");
  if (BLOCKED.has(subcommand))
    return fail("git", `git ${subcommand} is not in the shell allowlist`);
  if (READ_ONLY.has(subcommand)) {
    for (const token of rest) {
      if (
        /^--output(?:=|$)/.test(token) ||
        ["--ext-diff", "--textconv", "--no-index"].includes(token)
      ) {
        return fail("git", `git ${subcommand} option ${token} is not allowed`);
      }
      if (isSecretPath(token))
        return fail("secret", "reading a sensitive path through git is blocked");
    }
    return pass();
  }
  if (subcommand === "config") {
    return fail("git_config", "git config changes are blocked by the agent guard");
  }
  if (subcommand === "branch") {
    if (rest.some(isForceFlag) || rest.some((token) => token === "-D")) {
      return fail("force_removal", "force branch removal is blocked");
    }
    if (rest.some((token) => token === "-d" || token === "--delete")) {
      if (role !== "conductor")
        return fail("role_denied", "only the conductor may delete a merged branch");
      const branch = rest.find((token) => !isOption(token));
      if (!branch || !safeBranch(branch))
        return fail("git", "branch deletion needs a safe non-main branch");
      return pass();
    }
    const readFlags = new Set([
      "--show-current",
      "--list",
      "-a",
      "--all",
      "-r",
      "--remotes",
      "-v",
      "--verbose",
      "--contains",
      "--no-contains",
      "--merged",
      "--no-merged",
      "--format",
    ]);
    if (rest.some((token) => isOption(token) && !readFlags.has(token))) {
      return fail("git", "branch mutation is not allowed");
    }
    const positional = rest.filter((token) => !isOption(token));
    const splitAllowed =
      rest.includes("--list") ||
      rest.includes("--contains") ||
      rest.includes("--merged") ||
      rest.includes("--no-merged");
    if (positional.length > 0 && !splitAllowed)
      return fail("git", "branch creation is not allowed");
    if (rest.some((token) => isSecretPath(token)))
      return fail("secret", "sensitive git branch argument");
    return pass();
  }
  if (subcommand === "add") {
    if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
    if (rest.some((token) => ["--pathspec-from-file", "--pathspec-file-nul"].includes(token))) {
      return fail("git", "git add pathspec files are blocked");
    }
    for (const token of rest) {
      if (isOption(token)) continue;
      const problem = pathTokenSafe(token, root, { allowGlob: true });
      if (problem) return fail("path", problem);
    }
    return pass();
  }
  if (subcommand === "commit") {
    if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
    if (rest.some((token) => token === "--no-verify" || token === "-n")) {
      return fail("git", "git commit --no-verify is not allowed");
    }
    for (let argIndex = 0; argIndex < rest.length; argIndex += 1) {
      if (["--file", "-F", "--pathspec-from-file"].includes(rest[argIndex])) {
        const problem = pathTokenSafe(rest[argIndex + 1] ?? "", root);
        if (problem) return fail("path", problem);
      }
    }
    return pass();
  }
  if (subcommand === "push") {
    if (role === "reviewer") return fail("role_denied", "reviewer cannot push");
    let argIndex = 0;
    const safeFlags = new Set([
      "-u",
      "--set-upstream",
      "--porcelain",
      "--dry-run",
      "--verbose",
      "-v",
    ]);
    while (argIndex < rest.length && isOption(rest[argIndex])) {
      if (!safeFlags.has(rest[argIndex]))
        return fail("push", `git push option ${rest[argIndex]} is blocked`);
      argIndex += 1;
    }
    const remote = rest[argIndex];
    const refspecs = rest.slice(argIndex + 1);
    if (remote !== "origin") return fail("push", "only the origin remote may be pushed");
    if (refspecs.length === 0) return fail("push", "an explicit branch refspec is required");
    for (const refspec of refspecs) {
      if (refspec.startsWith("+") || refspec.startsWith(":"))
        return fail("force_push", "force push and delete refspecs are blocked");
      if (refspec.includes("refs/tags") || refspec.startsWith("refs/tags"))
        return fail("tag", "pushing tags is blocked");
      const parts = refspec.split(":");
      if (parts.length > 2) return fail("push", "malformed push refspec");
      if (!parts.every(safeBranch)) {
        return fail(
          "push",
          `push target ${refspec} is blocked (main/master, tags and force updates are protected)`,
        );
      }
    }
    return pass();
  }
  if (subcommand === "fetch") {
    if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
    if (rest.some((token) => !["origin", "--prune", "--no-tags"].includes(token))) {
      return fail("git", "git fetch allows only origin with --prune/--no-tags");
    }
    return pass();
  }
  if (subcommand === "worktree") {
    const action = rest[0];
    if (action === "list") return pass();
    if (role !== "conductor") return fail("role_denied", "only the conductor manages worktrees");
    if (!action || !["add", "lock", "unlock", "remove", "prune"].includes(action)) {
      return fail("git", `git worktree ${action ?? ""} is not allowed`);
    }
    if (rest.some(isForceFlag)) return fail("force_removal", "force worktree removal is blocked");
    if (action === "lock" && !rest.includes("--reason"))
      return fail("git", "worktree lock needs --reason");
    if ((action === "lock" || action === "unlock" || action === "remove") && rest.length < 2) {
      return fail("git", `git worktree ${action} needs a path`);
    }
    return pass();
  }
  return fail("git", `git ${subcommand} is not in the shell allowlist`);
}
