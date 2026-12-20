/**
 * Git hardening shared by the OpenCode shell hook and the agent-git helper.
 *
 * The flags neutralise repository-controlled hooks, fsmonitor commands, pager
 * invocation and bare-repository discovery. The environment additions keep
 * terminal prompts and editor invocations closed in non-interactive agent
 * shells. Filter drivers come from repository config plus .gitattributes, so
 * the helper also provides a pure audit for those settings.
 */

export const GIT_HARDENING_DESCRIPTION =
  "--no-pager, core.fsmonitor=false, safe.bareRepository=explicit, core.hooksPath=null device, core.pager=cat";

export function devNullPath(platform = process.platform) {
  return platform === "win32" ? "NUL" : "/dev/null";
}

export function gitHardeningConfigEntries(platform = process.platform) {
  return [
    ["core.fsmonitor", "false"],
    ["safe.bareRepository", "explicit"],
    ["core.hooksPath", devNullPath(platform)],
    ["core.pager", "cat"],
  ];
}

/** Prepends the hardening arguments without changing the requested operation. */
export function hardenedGitArgs(args = [], platform = process.platform) {
  const config = gitHardeningConfigEntries(platform).flatMap(([key, value]) => [
    "-c",
    `${key}=${value}`,
  ]);
  return ["--no-pager", ...config, ...args];
}

/** Adds non-interactive and config-isolation environment defaults. */
export function hardenedGitEnv(env = {}, platform = process.platform) {
  const next = {
    ...env,
    GIT_PAGER: "cat",
    PAGER: "cat",
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_EDITOR: "true",
  };
  const existingCount = Number.parseInt(next.GIT_CONFIG_COUNT ?? "0", 10);
  let count = Number.isInteger(existingCount) && existingCount >= 0 ? existingCount : 0;
  for (const [key, value] of gitHardeningConfigEntries(platform)) {
    next[`GIT_CONFIG_KEY_${count}`] = key;
    next[`GIT_CONFIG_VALUE_${count}`] = value;
    count += 1;
  }
  next.GIT_CONFIG_COUNT = String(count);
  return next;
}

function configSection(trimmed) {
  const match = /^\[([^\]]+)\]$/.exec(trimmed);
  if (!match) return null;
  return match[1]
    .replace(/^([^"\s]+)\s+"(.*)"$/, "$1.$2")
    .replace(/\s+/g, ".")
    .toLowerCase();
}

function unsafeConfigId(key, value) {
  if (key === "core.fsmonitor") {
    return value.trim().toLowerCase() === "false" ? null : "core.fsmonitor";
  }
  if (key === "core.hookspath") {
    const normalized = value.trim().toLowerCase();
    return !normalized || normalized === "/dev/null" ? null : "core.hookspath";
  }
  if (key === "core.sshcommand") return "core.sshcommand";
  if (/^filter\.[^.]+\.(?:clean|smudge|process)$/.test(key)) return "filter";
  if (/^include(?:if)?\.path$/.test(key)) return "include";
  if (/^alias\.[^.]+$/.test(key) && value.trim().startsWith("!")) return "alias.shell";
  if (/^diff\.(?:external|[^.]+\.(?:textconv|command))$/.test(key)) return "diff.external";
  if (key === "credential.helper") return "credential.helper";
  return null;
}

/** Finds repo/config lines that can execute commands or leak credentials. */
export function unsafeGitConfigLines(configText) {
  const findings = [];
  let section = "";
  for (const [index, line] of String(configText ?? "")
    .split(/\r?\n/)
    .entries()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";")) continue;
    if (trimmed.startsWith("[")) {
      section = configSection(trimmed) ?? "";
      continue;
    }
    const match = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(trimmed);
    if (!match) continue;
    const key = (section ? `${section}.${match[1]}` : match[1]).toLowerCase();
    const id = unsafeConfigId(key, match[2]);
    if (id) findings.push({ line: index + 1, id, text: trimmed });
  }
  return findings;
}
