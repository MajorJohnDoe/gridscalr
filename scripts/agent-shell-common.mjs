/**
 * Shared path, environment and redirection rules for the agent shell guard.
 * Pure functions only; the command validators and policy module compose them.
 */
import { posix } from "node:path";
import { devNullPath } from "./agent-git-hardening.mjs";

export const KNOWN_AGENT_ROLES = Object.freeze({
  conductor: "conductor",
  worker: "worker",
  reviewer: "reviewer",
  explore: "reviewer",
});

const SAFE_ENV_NAMES = new Set([
  "PATH",
  "NODE_ENV",
  "CI",
  "NO_COLOR",
  "FORCE_COLOR",
  "LANG",
  "LC_ALL",
  "TZ",
  "TERM",
]);
const DANGEROUS_ENV_PREFIXES = [
  "GIT_",
  "GH_",
  "GITHUB_",
  "LD_",
  "DYLD_",
  "BASH_",
  "ZSH_",
  "SSH_",
  "AWS_",
  "AZURE_",
  "GOOGLE_",
  "NPM_CONFIG_",
  "PYTHON",
  "PERL",
  "RUBY",
  "CURL_",
  "HTTP_",
  "HTTPS_",
  "ALL_PROXY",
  "NO_PROXY",
  "SSL_",
  "XDG_",
  "HIST",
];
const DANGEROUS_ENV_NAMES = new Set([
  "HOME",
  "PWD",
  "OLDPWD",
  "SHELL",
  "ENV",
  "IFS",
  "CDPATH",
  "TMPDIR",
  "PAGER",
  "EDITOR",
  "VISUAL",
  "PROMPT_COMMAND",
  "PS4",
  "SHELLOPTS",
  "BASHOPTS",
  "NODE_OPTIONS",
  "NODE_PATH",
  "NODE_EXTRA_CA_CERTS",
  "GRIDSCALR_AGENT_ROLE",
  "TERMINFO",
  "TERMCAP",
]);
const SECRET_SEGMENT =
  /(?:^|[\\/:])(?:\.ssh|\.aws|\.gnupg|\.kube|\.config[\\/]gh|\.config[\\/]opencode|\.local[\\/]share[\\/]opencode)(?:[\\/]|$)/i;
const SECRET_FILES =
  /(?:^|[\\/:])(?:\.git-credentials|\.netrc|\.npmrc|\.pypirc|known_hosts|authorized_keys|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|credentials(?:\.json)?)(?:[\\/]|$)/i;
const SECRET_ENV_FILE = /(?:^|[\\/:])\.env(?:\.(?!example(?:[\\/]|$))[^\\/]+)?(?:[\\/]|$)/i;
const SECRET_KEY_FILE = /\.(?:pem|key|p12|pfx)$/i;
const GIT_INTERNAL = /(?:^|[\\/:])\.git(?:[\\/]|$)/i;

export function normalizePath(value) {
  return String(value ?? "").replaceAll("\\", "/");
}

export function isGitInternalPath(value) {
  return GIT_INTERNAL.test(normalizePath(value));
}

export function isSecretPath(value) {
  const normalized = normalizePath(value);
  return (
    SECRET_SEGMENT.test(normalized) ||
    SECRET_FILES.test(normalized) ||
    SECRET_ENV_FILE.test(normalized) ||
    SECRET_KEY_FILE.test(normalized) ||
    /(?:^|[\\/])\.env$/i.test(normalized)
  );
}

export function isSensitivePath(value) {
  return isGitInternalPath(value) || isSecretPath(value);
}

/** Checks raw tokens as well as --flag=value and attached short-flag values. */
export function isSecretToken(value) {
  if (typeof value !== "string") return false;
  const normalized = normalizePath(value);
  const candidates = [normalized];
  const equals = normalized.indexOf("=");
  if (equals >= 0) {
    const rhs = normalized.slice(equals + 1).replace(/^=/, "");
    if (rhs) candidates.push(rhs);
  }
  const withoutOption = normalized
    .replace(/^--?[A-Za-z][A-Za-z0-9-]*=/, "")
    .replace(/^--?[A-Za-z][A-Za-z0-9-]*/, "")
    .replace(/^=/, "");
  if (withoutOption) candidates.push(withoutOption);
  return candidates.some((candidate) => isSecretPath(candidate));
}

export function parseLongOption(token) {
  if (typeof token !== "string" || !token.startsWith("--") || token === "--") return null;
  const equals = token.indexOf("=");
  return {
    name: equals === -1 ? token : token.slice(0, equals),
    value: equals === -1 ? null : token.slice(equals + 1),
    hasValue: equals !== -1,
  };
}

export function fail(code, reason) {
  return { allowed: false, code, reason };
}

export function pass() {
  return { allowed: true, code: "allowed", reason: "" };
}

export function isOption(value) {
  return typeof value === "string" && value.startsWith("-") && value !== "-";
}

export function isSafeEnvName(name) {
  if (SAFE_ENV_NAMES.has(name)) return true;
  if (!/^[A-Z_][A-Z0-9_]*$/.test(name)) return false;
  if (DANGEROUS_ENV_NAMES.has(name)) return false;
  return !DANGEROUS_ENV_PREFIXES.some((prefix) => name.startsWith(prefix));
}

export function pathTokenSafe(token, root, { allowGlob = false } = {}) {
  if (typeof token !== "string" || token.length === 0) return "empty path";
  const normalized = normalizePath(token);
  if (normalized.includes("\0") || normalized.includes("\n")) return "control character in path";
  if (!allowGlob && /[*?[\]]/.test(normalized)) return `glob path ${token} is not allowed`;
  if (normalized.startsWith("~")) return `home-relative path ${token} is not allowed`;
  if (isSensitivePath(normalized)) return `sensitive path ${token} is not allowed`;
  if (normalized.startsWith("/") || /^[A-Za-z]:\//.test(normalized)) {
    if (!root) return `absolute path ${token} is not allowed`;
    const normalizedRoot = normalizePath(root).replace(/\/+$/, "");
    const resolved = posix.normalize(normalized);
    if (resolved !== normalizedRoot && !resolved.startsWith(`${normalizedRoot}/`)) {
      return `path ${token} is outside the worktree`;
    }
    return null;
  }
  if (normalized.split("/").includes("..")) return `path ${token} escapes the worktree`;
  if (root) {
    const base = normalizePath(root).replace(/\/+$/, "");
    const resolved = posix.normalize(`${base}/${normalized}`);
    if (resolved !== base && !resolved.startsWith(`${base}/`)) {
      return `path ${token} escapes the worktree`;
    }
  }
  return null;
}

export function validateEnvValue(name, value, expansions) {
  if (value.includes("\0") || value.includes("\n")) return "control character in environment value";
  for (const expansion of expansions ?? []) {
    if (name !== "PATH" || expansion !== "PATH")
      return `variable expansion $${expansion} is not allowed`;
  }
  if (!isSafeEnvName(name)) return `environment variable ${name} is not allowed`;
  if (isSensitivePath(value)) return `sensitive path in environment variable ${name}`;
  if (name === "PATH") {
    if (value.includes("~") || value.includes("..")) return "unsafe PATH value";
    const segments = value.split(":").filter(Boolean);
    if (segments.some((segment) => !segment.startsWith("/") && segment !== "$PATH")) {
      return "PATH entries must be absolute";
    }
    return null;
  }
  if (/[\s;&|`$()<>]/.test(value)) return `unsafe value for environment variable ${name}`;
  return null;
}

export function validateAssignment(assignment) {
  const { name, value, expansions = [] } = assignment;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return "invalid environment assignment";
  if (!isSafeEnvName(name)) return `environment variable ${name} is not allowed`;
  return validateEnvValue(name, value, expansions);
}

export function checkArgExpansions(args, argExpansions, executable) {
  for (let index = 0; index < args.length; index += 1) {
    const expansions = argExpansions[index] ?? [];
    if (expansions.length === 0) continue;
    if (executable === "export" && index === 0) {
      const equals = args[0].indexOf("=");
      const name = equals === -1 ? "" : args[0].slice(0, equals);
      if (name === "PATH" && expansions.every((item) => item === "PATH")) continue;
    }
    return fail("expanded_argument", "variable expansion in command arguments is not allowed");
  }
  return null;
}

export function checkRedirections(redirections) {
  for (const redirection of redirections) {
    if (redirection.targetExpansions?.length) {
      return fail("redirection", "variable expansion in a redirection target is not allowed");
    }
    const target = redirection.target;
    if (isGitInternalPath(target)) return fail("git_write", "writes to .git are blocked");
    if (isSecretPath(target)) return fail("secret", "redirection to a sensitive path is blocked");
    const safeTarget = target === "/dev/null";
    const fdDup = /^(?:&)?[0-9]+$/.test(target) && redirection.op.includes("&");
    if (!safeTarget && !fdDup) {
      return fail("redirection", `file redirection to ${target} is not allowed`);
    }
  }
  return null;
}

export function checkGitConfigOverride(value, platform = process.platform) {
  const equals = String(value).indexOf("=");
  if (equals <= 0) return "malformed git -c override";
  const key = String(value).slice(0, equals).toLowerCase();
  const val = String(value)
    .slice(equals + 1)
    .toLowerCase();
  const allowed = new Map([
    ["core.fsmonitor", ["false"]],
    ["safe.barepository", ["explicit"]],
    ["core.hookspath", [devNullPath(platform).toLowerCase()]],
    ["core.pager", ["cat"]],
  ]);
  if (!allowed.get(key)?.includes(val)) return `git -c ${key} is not an allowed hardening override`;
  return null;
}

export function safeBranch(value) {
  if (!value || value === "HEAD") return false;
  let name = value;
  if (name.startsWith("refs/heads/")) name = name.slice("refs/heads/".length);
  else if (name.startsWith("refs/")) return false;
  if (name === "main" || name === "master") return false;
  if (/^v[0-9]/.test(name)) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(name)) return false;
  if (name.startsWith("-") || name.endsWith("/") || name.endsWith(".lock")) return false;
  if (name.includes("..") || name.includes("@{")) return false;
  return true;
}
