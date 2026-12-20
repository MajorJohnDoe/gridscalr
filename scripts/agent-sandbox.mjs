/**
 * Reproducible container invocation for a GridScalr agent phase.
 *
 * A worktree is working isolation, not a security boundary. The container
 * recipe mounts only the phase workspace, drops capabilities, uses a read-only
 * root filesystem with tmpfs home/tmp, never mounts host credential stores and
 * defaults to --network none. Use an internal network plus an allowlisting proxy
 * only when the task needs model or GitHub access.
 */
import { resolve } from "node:path";
import { invokedDirectly } from "./scriptEntry.mjs";

export const SANDBOX_IMAGE = "gridscalr-agent-sandbox:opencode-2.1.4";
export const RESTRICTED_NETWORK = "gridscalr-agent-internal";

export function sandboxRunArguments({
  worktree,
  image = SANDBOX_IMAGE,
  network = "none",
  proxy = null,
  command = ["opencode"],
} = {}) {
  if (typeof worktree !== "string" || !worktree.trim()) {
    throw new Error("A phase worktree path is required.");
  }
  const source = resolve(worktree);
  if (source === "/" || source === "/root" || source === "/home") {
    throw new Error("Refusing to mount a broad host directory as the sandbox worktree.");
  }
  if (network !== "none" && network !== RESTRICTED_NETWORK) {
    throw new Error("Only --network none or the internal restricted network is allowed.");
  }
  const proxyArgs = proxy ? ["--env", `HTTPS_PROXY=${proxy}`, "--env", `HTTP_PROXY=${proxy}`] : [];
  return [
    "run",
    "--rm",
    "--init",
    "--read-only",
    "--user",
    "1000:1000",
    "--workdir",
    "/worktree",
    "--mount",
    `type=bind,source=${source},target=/worktree`,
    "--network",
    network,
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--pids-limit",
    "512",
    "--tmpfs",
    "/home/agent:rw,nosuid,size=256m",
    "--tmpfs",
    "/tmp:rw,nosuid,size=1g",
    "--env",
    "HOME=/home/agent",
    "--env",
    "XDG_CONFIG_HOME=/home/agent/.config",
    "--env",
    "XDG_CACHE_HOME=/home/agent/.cache",
    "--env",
    "PATH=/usr/local/bin:/usr/bin:/bin",
    ...proxyArgs,
    image,
    ...command,
  ];
}

function parseArguments(argv) {
  const options = { network: "none", image: SANDBOX_IMAGE, command: ["opencode"] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--worktree") options.worktree = argv[++index];
    else if (arg === "--image") options.image = argv[++index];
    else if (arg === "--network") options.network = argv[++index];
    else if (arg === "--proxy") options.proxy = argv[++index];
    else if (arg === "--") {
      options.command = argv.slice(index + 1);
      break;
    } else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function shellQuote(value) {
  return /^[A-Za-z0-9_./:=+-]+$/.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`;
}

function main() {
  const args = process.argv.slice(2);
  const options = parseArguments(args);
  if (options.help) {
    console.log(
      "Usage: node scripts/agent-sandbox.mjs --worktree <path> [--image <tag>] " +
        "[--network none|gridscalr-agent-internal] [--proxy <url>] [-- <command...>]",
    );
    return;
  }
  const invocation = sandboxRunArguments(options);
  console.log(["docker", ...invocation].map(shellQuote).join(" "));
}

if (invokedDirectly(import.meta.url)) main();
