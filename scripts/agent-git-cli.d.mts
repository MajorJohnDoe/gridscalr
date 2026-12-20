export const AGENT_GIT_SCRIPT: string;
export function isAgentGitScript(script: unknown, root?: string): boolean;
export function parseAgentGitCli(argv: readonly string[]): { agent: string; args: string[] };
export function agentGitRoleProblem(expectedRole: string, argv: readonly string[]): string | null;
