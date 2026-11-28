export type NodeModulesAction = "install" | "replace-symlink" | "keep" | "refuse";

export interface NodeModulesEntry {
  isSymbolicLink: boolean;
  isDirectory: boolean;
}

export interface NodeModulesPlan {
  action: NodeModulesAction;
  reason: string;
}

export function nodeModulesPlan(entry: NodeModulesEntry | null): NodeModulesPlan;
