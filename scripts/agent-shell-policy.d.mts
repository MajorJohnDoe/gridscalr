export const KNOWN_AGENT_ROLES: Readonly<Record<string, string>>;

export interface GuardDecision {
  allowed: boolean;
  code: string;
  reason: string;
}

export interface PermissionEventLike {
  action?: string;
  agent?: string;
  resources?: readonly string[];
  effect?: string;
}

export interface ParsedSegment {
  argv: string[];
  argExpansions: string[][];
  assignments: { name: string; value: string; expansions: string[] }[];
  redirections: { op: string; target: string; targetExpansions: string[] }[];
  subshell?: boolean;
}

export interface ParsedShellCommand {
  segments: ParsedSegment[];
  encoded: string[];
}

export function isGitInternalPath(path: string): boolean;
export function isSecretPath(path: string): boolean;
export function isSensitivePath(path: string): boolean;
export function isSafeEnvName(name: string): boolean;
export function normalizePath(value: string): string;
export function roleForAgent(agent: string): string | null;
export function evaluateShellCommand(
  command: string,
  options?: { agent?: string; root?: string },
): GuardDecision;
export function evaluatePermissionEvent(
  event: PermissionEventLike,
  options?: { root?: string },
): GuardDecision;
export function evaluateToolBeforeEvent(
  event: { tool?: string; agent?: string; input?: { command?: string } },
  options?: { agent?: string; root?: string },
): GuardDecision;
export function evaluateGitArgs(
  args?: readonly string[],
  options?: { agent?: string; root?: string },
): GuardDecision;
export function parseShellCommand(command: string): ParsedShellCommand;
export class ParseError extends Error {}
export function findEncodedPayloads(value: string): string[];
