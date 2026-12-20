export const SANDBOX_IMAGE: string;
export const RESTRICTED_NETWORK: "gridscalr-agent-internal";
export function sandboxRunArguments(options?: {
  worktree?: string;
  image?: string;
  network?: string;
  proxy?: string | null;
  command?: readonly string[];
}): string[];
