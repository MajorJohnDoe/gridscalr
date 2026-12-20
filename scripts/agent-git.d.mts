export function parseAgentGitCli(
  argv: readonly string[],
  env?: NodeJS.ProcessEnv,
): { agent: string; args: string[] };
export function runAgentGit(
  args: readonly string[],
  options?: { root?: string; env?: NodeJS.ProcessEnv; agent?: string },
): { code: number; stdout: string; stderr: string; blocked: boolean };
