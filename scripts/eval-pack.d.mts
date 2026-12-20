export declare const REQUIRED_CATEGORIES: readonly string[];
export declare const TASK_PACK_PATH: string;
export interface EvalFixture {
  path: string;
  sha256: string;
  role: string;
}
export interface EvalTask {
  id: string;
  title: string;
  category: string;
  baseSha?: string;
  referenceSha?: string;
  prompt: string;
  context: string;
  acceptance: string;
  fixtures: EvalFixture[];
  runbook: string;
  scoring: string;
}
export interface EvalTaskPack {
  version: number;
  tasks: EvalTask[];
}
export declare function sha256Text(text: string): string;
export declare function sha256File(root: string, relativePath: string): string;
export declare function taskPackProblems(
  pack: unknown,
  options?: { fileHash?: (relativePath: string) => string | null },
): string[];
export declare function loadTaskPack(root: string): EvalTaskPack;
export declare function validateRepoTaskPack(root: string): {
  pack: EvalTaskPack;
  problems: string[];
};
