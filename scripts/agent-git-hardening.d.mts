export const GIT_HARDENING_DESCRIPTION: string;
export function devNullPath(platform?: string): string;
export function gitHardeningConfigEntries(platform?: string): [string, string][];
export function hardenedGitArgs(args?: readonly string[], platform?: string): string[];
export function hardenedGitEnv(
  env?: Record<string, string | undefined>,
  platform?: string,
): Record<string, string | undefined>;
export function unsafeGitConfigLines(
  configText: string,
): { line: number; id: string; text: string }[];
