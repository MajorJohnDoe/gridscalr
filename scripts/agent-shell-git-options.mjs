/**
 * Option audits for Git commands allowed by the agent shell guard.
 *
 * Read-only Git commands are only read-only when options cannot execute a
 * pager/external program or read arbitrary files. Long options accept
 * --flag=value and Git's parse-options abbreviations; short options accept
 * attached values and flag clusters such as -F.env or -nF.env.
 */
import {
  fail,
  isGitInternalPath,
  isOption,
  isSecretToken,
  parseLongOption,
  pathTokenSafe,
} from "./agent-shell-common.mjs";

const READ_ONLY_FORBIDDEN_LONG = [
  "--output",
  "--ext-diff",
  "--textconv",
  "--no-index",
  "--open-files-in-pager",
  "--show-signature",
  "--ext-grep",
];
const READ_ONLY_FILE_LONG = new Set([
  "--contents",
  "--ignore-revs-file",
  "--exclude-from",
  "--exclude-per-directory",
  "--file",
]);
const READ_ONLY_FILE_LONG_SAFE_EXACT = {
  blame: new Set(["--ignore-rev"]),
  "ls-files": new Set(["--exclude"]),
};
const READ_ONLY_SHORT = {
  grep: { argTaking: new Set(["e", "f", "A", "B", "C", "m"]), file: new Set(["f"]) },
  blame: { argTaking: new Set(["S", "L", "C", "M"]), file: new Set(["S"]) },
  diff: {
    argTaking: new Set(["S", "G", "l", "C", "M", "B", "L", "O", "U", "I"]),
    file: new Set(),
  },
  log: {
    argTaking: new Set(["n", "L", "S", "G", "l", "C", "M", "B", "O", "U", "I"]),
    file: new Set(),
  },
  show: {
    argTaking: new Set(["n", "L", "S", "G", "l", "C", "M", "B", "O", "U", "I"]),
    file: new Set(),
  },
  "ls-files": { argTaking: new Set(["x", "X"]), file: new Set(["X"]) },
};
const SAFE_LONG_PREFIXES = new Set(["--text", "--ignore-rev", "--exclude"]);
const COMMIT_FORBIDDEN_LONG = ["--no-verify", "--gpg-sign", "--no-post-rewrite"];
const COMMIT_FILE_LONG = new Set(["--file", "--template", "--pathspec-from-file"]);
const COMMIT_SHORT = {
  argTaking: new Set(["m", "C", "c", "u"]),
  forbidden: new Set(["n", "S"]),
  file: new Set(["F", "t"]),
};
const ADD_FORBIDDEN_LONG = ["--pathspec-from-file", "--pathspec-file-nul"];

/** True for a forbidden long option or an unambiguous Git abbreviation of one. */
export function matchesForbiddenLong(name, forbiddenNames) {
  if (!name || !name.startsWith("--")) return false;
  if (SAFE_LONG_PREFIXES.has(name)) return false;
  return forbiddenNames.some((option) => option === name || option.startsWith(name));
}

/** Parses a short-option token far enough to find forbidden flags and file values. */
export function scanShortToken(token, { argTaking, forbidden, file }) {
  if (
    typeof token !== "string" ||
    !token.startsWith("-") ||
    token.startsWith("--") ||
    token === "-"
  ) {
    return null;
  }
  const body = token.slice(1);
  const flags = [];
  for (let index = 0; index < body.length; index += 1) {
    const flag = body[index];
    if (flag === "=") return { kind: "flags", flags };
    if (forbidden.has(flag)) return { kind: "forbidden", flag, flags };
    if (file.has(flag)) {
      const rest = body.slice(index + 1);
      return {
        kind: "file",
        flag,
        value: rest ? rest.replace(/^=/, "") : null,
        hasAttached: rest.length > 0,
        flags,
      };
    }
    if (argTaking.has(flag)) return { kind: "arg", flag, flags };
    flags.push(flag);
  }
  return { kind: "flags", flags };
}

function readPathValue(long, rest, index) {
  return long.hasValue ? long.value : rest[index + 1];
}

function validatePath(value, root, code, message) {
  if (value === undefined || value === null) return fail(code, message);
  const problem = pathTokenSafe(value, root);
  return problem ? fail("path", problem) : null;
}

function commonTokenProblem(token) {
  if (isGitInternalPath(token)) return fail("git_write", "explicit .git access is blocked");
  if (isSecretToken(token))
    return fail("secret", "reading a sensitive path through git is blocked");
  return null;
}

function resolveFileLongOption(name, fileLong, safeExact) {
  if (safeExact.has(name)) return { kind: "none" };
  if (fileLong.has(name)) return { kind: "file", option: name };
  const matches = [...fileLong].filter((option) => option.startsWith(name));
  if (matches.length === 0) return { kind: "none" };
  if (matches.length > 1) return { kind: "ambiguous" };
  return { kind: "file", option: matches[0] };
}

function checkLongOption(
  token,
  rest,
  index,
  root,
  forbiddenLong,
  fileLong,
  command,
  safeExact = new Set(),
) {
  const long = parseLongOption(token);
  if (!long) return null;
  if (matchesForbiddenLong(long.name, forbiddenLong)) {
    return fail("git", `git ${command} option ${long.name} is not allowed`);
  }
  const resolved = resolveFileLongOption(long.name, fileLong, safeExact);
  if (resolved.kind === "ambiguous") {
    return fail("git", `git ${command} option ${long.name} is ambiguous and not allowed`);
  }
  if (resolved.kind !== "file") return null;
  const value = readPathValue(long, rest, index);
  const problem = validatePath(
    value,
    root,
    "path",
    `git ${command} ${resolved.option} needs a path`,
  );
  if (problem) return problem;
  if (!long.hasValue) rest[index + 1] = undefined;
  return null;
}

function checkShortOption(token, rest, index, root, config, forbiddenShort, command) {
  const scan = scanShortToken(token, {
    argTaking: config.argTaking ?? new Set(),
    forbidden: config.forbidden ?? forbiddenShort,
    file: config.file ?? new Set(),
  });
  if (!scan) return null;
  if (scan.kind === "forbidden") {
    return fail("git", `git ${command} option -${scan.flag} is not allowed`);
  }
  if (scan.kind !== "file") return null;
  let value = scan.value;
  if (value === null) {
    value = rest[index + 1];
    if (value !== undefined) rest[index + 1] = undefined;
  }
  return validatePath(value, root, "path", `git ${command} -${scan.flag} needs a path`);
}

function checkReadOnly(subcommand, rest, root) {
  const config = READ_ONLY_SHORT[subcommand] ?? {};
  const forbiddenShort = new Set(["O"]);
  const safeFileExact = READ_ONLY_FILE_LONG_SAFE_EXACT[subcommand] ?? new Set();
  let positionalOnly = false;
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === undefined) continue;
    const common = commonTokenProblem(token);
    if (common) return common;
    if (
      ["log", "show", "diff"].includes(subcommand) &&
      typeof token === "string" &&
      token.includes("%G")
    ) {
      return fail("git", `git ${subcommand} signature formatting is not allowed`);
    }
    if (positionalOnly) continue;
    if (token === "--") {
      positionalOnly = true;
      continue;
    }
    const longProblem = checkLongOption(
      token,
      rest,
      index,
      root,
      READ_ONLY_FORBIDDEN_LONG,
      READ_ONLY_FILE_LONG,
      subcommand,
      safeFileExact,
    );
    if (longProblem) return longProblem;
    const shortProblem = checkShortOption(
      token,
      rest,
      index,
      root,
      config,
      forbiddenShort,
      subcommand,
    );
    if (shortProblem) return shortProblem;
  }
  return null;
}

export function checkReadOnlyGitArguments(subcommand, rest, root) {
  return checkReadOnly(subcommand, [...rest], root);
}

export function checkCommitGitArguments(rest, root) {
  const tokens = [...rest];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === undefined) continue;
    const common = commonTokenProblem(token);
    if (common) return common;
    if (token === "--") continue;
    const longProblem = checkLongOption(
      token,
      tokens,
      index,
      root,
      COMMIT_FORBIDDEN_LONG,
      COMMIT_FILE_LONG,
      "commit",
    );
    if (longProblem) return longProblem;
    const shortProblem = checkShortOption(
      token,
      tokens,
      index,
      root,
      COMMIT_SHORT,
      COMMIT_SHORT.forbidden,
      "commit",
    );
    if (shortProblem) return shortProblem;
  }
  return null;
}

export function checkAddGitArguments(rest, root) {
  for (const token of rest) {
    if (typeof token !== "string") continue;
    const common = commonTokenProblem(token);
    if (common) return common;
    const long = parseLongOption(token);
    if (long) {
      if (matchesForbiddenLong(long.name, ADD_FORBIDDEN_LONG)) {
        return fail("git", `git add option ${long.name} is not allowed`);
      }
      if (long.name === "--chmod") continue;
      continue;
    }
    if (isOption(token)) continue;
    const problem = pathTokenSafe(token, root, { allowGlob: true });
    if (problem) return fail("path", problem);
  }
  return null;
}
