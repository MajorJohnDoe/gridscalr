/**
 * Command-family validators for the agent shell guard.
 * Each validator receives arguments after the executable and returns a
 * decision from agent-shell-common.mjs.
 */
import {
  checkArgExpansions,
  fail,
  isOption,
  isSafeEnvName,
  isSecretToken,
  parseLongOption,
  pass,
  pathTokenSafe,
  validateEnvValue,
} from "./agent-shell-common.mjs";
import { checkGit } from "./agent-shell-git-commands.mjs";
import { checkGh } from "./agent-shell-gh.mjs";
import { agentGitRoleProblem, isAgentGitScript, parseAgentGitCli } from "./agent-git-cli.mjs";

function checkNpm(role, args) {
  if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
  const sub = args[0];
  if (!sub) return fail("npm", "npm subcommand is required");
  if (
    [
      "publish",
      "unpublish",
      "login",
      "logout",
      "adduser",
      "token",
      "owner",
      "access",
      "deprecate",
    ].includes(sub)
  ) {
    return fail("release", `npm ${sub} is blocked`);
  }
  if (sub === "run") {
    const script = args[1];
    if (!script || isOption(script) || !/^[A-Za-z0-9:_.-]+$/.test(script)) {
      return fail("npm", "npm run needs a script name");
    }
    if (/^(?:publish|release|deploy)/i.test(script))
      return fail("release", `npm run ${script} is blocked`);
    return pass();
  }
  if (sub === "test") return pass();
  if (sub === "ci") {
    const allowed = new Set([
      "--prefer-offline",
      "--no-audit",
      "--no-fund",
      "--offline",
      "--ignore-scripts",
    ]);
    if (args.slice(1).some((arg) => !allowed.has(arg)))
      return fail("npm", "unsupported npm ci argument");
    return pass();
  }
  if (["ls", "--version", "-v"].includes(sub)) return pass();
  return fail("npm", `npm ${sub} is not in the shell allowlist`);
}

function checkNpx(role, args) {
  if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
  const packageName = args[0];
  if (!packageName || isOption(packageName))
    return fail("npx", "npx package must be named explicitly");
  if (!new Set(["vitest", "tsc", "prettier", "eslint", "playwright"]).has(packageName)) {
    return fail("npx", `npx package ${packageName} is not allowed`);
  }
  if (
    args
      .slice(1)
      .some((token) => ["-y", "--yes", "-p", "--package", "--call", "-c"].includes(token))
  ) {
    return fail("npx", "npx package installation flags are not allowed");
  }
  return pass();
}

function checkNode(role, root, args) {
  if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
  if (args.length === 1 && (args[0] === "--version" || args[0] === "-v")) return pass();
  if (args[0] === "--test") {
    if (args.length < 2) return fail("node", "node --test needs a test file");
    for (const token of args.slice(1)) {
      if (isOption(token)) return fail("node", "node --test options are not allowed");
      const problem = pathTokenSafe(token, root);
      if (problem) return fail("path", problem);
    }
    return pass();
  }
  const script = args[0];
  if (!script || isOption(script))
    return fail("node", "node inline evaluation and options are not allowed");
  if (!/\.(?:mjs|cjs|js|ts)$/.test(script))
    return fail("node", "node must run a repository script file");
  const helperScript = isAgentGitScript(script, root);
  const problem = pathTokenSafe(script, root);
  const helperParentProblem = helperScript && problem === `path ${script} escapes the worktree`;
  if (problem && !helperParentProblem) return fail("path", problem);
  for (const token of args.slice(1)) {
    if (isSecretToken(token)) return fail("secret", "sensitive path in node script arguments");
  }
  if (helperScript) {
    const helperArgs = args.slice(1);
    const roleProblem = agentGitRoleProblem(role, helperArgs);
    if (roleProblem) return fail("role_denied", roleProblem);
    const parsed = parseAgentGitCli(helperArgs);
    if (parsed.args.length === 0) return fail("git", "agent-git needs git arguments");
    if (parsed.args.length === 1 && ["--help", "-h"].includes(parsed.args[0])) return pass();
    const gitDecision = checkGit(role, root, parsed.args);
    if (!gitDecision.allowed) return gitDecision;
  }
  return pass();
}

function checkCargo(role, root, args) {
  if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
  const sub = args[0];
  if (!sub) return fail("cargo", "cargo subcommand is required");
  if (
    [
      "publish",
      "install",
      "login",
      "logout",
      "owner",
      "yank",
      "search",
      "add",
      "remove",
      "update",
      "vendor",
      "new",
      "init",
    ].includes(sub)
  ) {
    return fail("release", `cargo ${sub} is not allowed`);
  }
  if (!["fmt", "check", "test", "build", "clippy", "metadata", "--version", "-V"].includes(sub)) {
    return fail("cargo", `cargo ${sub} is not in the shell allowlist`);
  }
  for (let index = 1; index < args.length; index += 1) {
    const token = args[index];
    if (token === undefined) continue;
    const long = parseLongOption(token);
    if (token.startsWith("-Z")) {
      return fail("cargo", `cargo ${token} is not allowed`);
    }
    if (long && (long.name === "--config" || "--config".startsWith(long.name))) {
      return fail("cargo", `cargo ${long.name} is not allowed`);
    }
    if (long?.name === "--manifest-path") {
      const value = long.hasValue ? long.value : args[index + 1];
      if (!long.hasValue) args[index + 1] = undefined;
      const problem = pathTokenSafe(value ?? "", root);
      if (problem) return fail("path", problem);
    }
  }
  return pass();
}

function checkExport(args, argExpansions) {
  if (args.length !== 1) return fail("export", "export needs one NAME=value assignment");
  const equals = args[0].indexOf("=");
  if (equals <= 0) return fail("export", "export needs NAME=value");
  const name = args[0].slice(0, equals);
  const value = args[0].slice(equals + 1);
  if ((argExpansions[0] ?? []).some((item) => name !== "PATH" || item !== "PATH")) {
    return fail("expanded_argument", "variable expansion in export is not allowed");
  }
  if (!isSafeEnvName(name))
    return fail("environment", `environment variable ${name} is not allowed`);
  const problem = validateEnvValue(name, value, argExpansions[0] ?? []);
  return problem ? fail("environment", problem) : pass();
}

export function checkCommand(role, root, executable, args, argExpansions) {
  const expansionError = checkArgExpansions(args, argExpansions, executable);
  if (expansionError) return expansionError;
  if (executable === "export") return checkExport(args, argExpansions);
  if (executable === "cd") {
    if (args.length !== 1) return fail("cd", "cd needs one directory");
    const problem = pathTokenSafe(args[0], root);
    return problem ? fail("path", problem) : pass();
  }
  if (executable === "mkdir") {
    if (role === "reviewer") return fail("role_denied", "reviewer is read-only");
    const paths = args.filter((token) => token !== "-p");
    if (paths.length !== args.length - (args.includes("-p") ? 1 : 0) || paths.some(isOption)) {
      return fail("mkdir", "mkdir only allows -p and paths");
    }
    if (paths.length === 0) return fail("mkdir", "mkdir needs a path");
    for (const token of paths) {
      const problem = pathTokenSafe(token, root);
      if (problem) return fail("path", problem);
    }
    return pass();
  }
  if (executable === "git") return checkGit(role, root, args);
  if (executable === "npm") return checkNpm(role, args);
  if (executable === "npx") return checkNpx(role, args);
  if (executable === "node") return checkNode(role, root, args);
  if (executable === "cargo") return checkCargo(role, root, args);
  if (executable === "gh") return checkGh(role, root, args);
  if (executable === "pwd") {
    return args.length === 0 ? pass() : fail("read", "pwd takes no arguments");
  }
  if (
    [
      "eval",
      "exec",
      "source",
      ".",
      "bash",
      "sh",
      "zsh",
      "dash",
      "python",
      "python3",
      "perl",
      "ruby",
    ].includes(executable)
  ) {
    return fail("eval", "dynamic shell or interpreter evaluation is blocked");
  }
  if (["base64", "base32", "xxd", "openssl"].includes(executable)) {
    return fail("encoded", "base64-like decoding and encoding commands are blocked");
  }
  if (
    [
      "curl",
      "wget",
      "nc",
      "ncat",
      "socat",
      "ssh",
      "scp",
      "sftp",
      "rsync",
      "ftp",
      "telnet",
    ].includes(executable)
  ) {
    return fail("network", "network and exfiltration commands are blocked");
  }
  if (["env", "printenv", "set"].includes(executable))
    return fail("secret", "environment dumps are blocked");
  if (
    ["rm", "mv", "cp", "touch", "chmod", "chown", "ln", "tee", "dd", "truncate"].includes(
      executable,
    )
  ) {
    return fail("write", "filesystem mutation commands are not in the shell allowlist");
  }
  return fail("command", `command ${executable} is not in the shell allowlist`);
}
