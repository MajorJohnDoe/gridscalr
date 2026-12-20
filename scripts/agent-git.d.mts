export function runAgentGit(
  args: readonly string[],
  options?: { root?: string; env?: NodeJS.ProcessEnv },
): { code: number; stdout: string; stderr: string; blocked: boolean };
