/**
 * Git command validator for the agent shell guard.
 *
 * A linked worktree is protected by blocking explicit .git writes, config and
 * hook changes, tag/merge operations (the conductor-only exact
 * `git merge --ff-only origin/main` fast-forward is the single exception),
 * force pushes and force worktree/branch removal. Branch pushes are limited to
 * explicit non-main branch refspecs on the origin remote.
 */
import {
  checkGitConfigOverride,
  fail,
  isOption,
  isSecretToken,
  pass,
  safeBranch,
} from "./agent-shell-common.mjs";
import {
  checkAddGitArguments,
  checkCommitGitArguments,
  checkReadOnlyGitArguments,
  scanShortToken,
} from "./agent-shell-git-options.mjs";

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
  let configOverride = false;
  while (index < args.length) {
    const arg = args[index];
    if (arg === "--no-pager" || arg === "-P") {
      index += 1;
      continue;
    }
    if (arg === "-c") {
      const problem = checkGitConfigOverride(args[index + 1] ?? "");
      if (problem) return fail("git_config", problem);
      configOverride = true;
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
  if (subcommand === "tag") return fail("tag", "creating or changing git tags is blocked");
  if (subcommand === "merge") {
    if (role !== "conductor") {
      return fail("role_denied", "only the conductor may fast-forward the primary checkout");
    }
    if (configOverride) {
      return fail("git", "git -c overrides are not allowed for git merge");
    }
    if (rest.length !== 2 || rest[0] !== "--ff-only" || rest[1] !== "origin/main") {
      return fail(
        "git",
        "git merge is not in the shell allowlist (only git merge --ff-only origin/main is allowed for the conductor)",
      );
    }
    return pass();
  }
  if (BLOCKED.has(subcommand))
    return fail("git", `git ${subcommand} is not in the shell allowlist`);
  if (READ_ONLY.has(subcommand)) {
    const problem = checkReadOnlyGitArguments(subcommand, rest, root);
    return problem ?? pass();
  }
  if (subcommand === "config") {
    return fail("git_config", "git config changes are blocked by the agent guard");
  }
  if (subcommand === "branch") {
    const shortScans = rest
      .filter((token) => isOption(token) && !token.startsWith("--"))
      .map((token) =>
        scanShortToken(token, {
          argTaking: new Set(["u"]),
          forbidden: new Set(),
          file: new Set(),
        }),
      );
    const shortFlags = shortScans.flatMap((scan) => scan?.flags ?? []);
    const forceRemoval =
      rest.some(isForceFlag) ||
      shortFlags.includes("D") ||
      shortFlags.includes("f") ||
      shortScans.some((scan) => scan?.kind === "forbidden" && scan.flag === "D");
    if (forceRemoval) {
      return fail("force_removal", "force branch removal is blocked");
    }
    const deleteRequested =
      shortFlags.includes("d") ||
      rest.some((token) => token === "--delete" || token.startsWith("--delete="));
    if (deleteRequested) {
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
      "-vv",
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
    if (rest.some((token) => isSecretToken(token)))
      return fail("secret", "sensitive git branch argument");
    return pass();
  }
  if (subcommand === "add") {
    if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
    const problem = checkAddGitArguments(rest, root);
    return problem ?? pass();
  }
  if (subcommand === "commit") {
    if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
    const problem = checkCommitGitArguments(rest, root);
    return problem ?? pass();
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
