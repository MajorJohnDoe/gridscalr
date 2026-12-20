export interface ChangeClasses {
  ui: boolean;
  rust: boolean;
}

export interface DiffRange {
  base: string | null;
  head: string;
  allFiles: boolean;
}

export interface DiffInput {
  eventName: string;
  before?: string;
  sha?: string;
  pullRequest?: {
    base?: { sha?: string };
    head?: { sha?: string };
  } | null;
  mergeGroup?: {
    base_sha?: string;
    head_sha?: string;
  } | null;
}

export const ALL_ZERO_SHA: string;

export const FALLBACK_CLASSES: Readonly<ChangeClasses>;

export function classifyChanges(files: readonly string[]): ChangeClasses;

export function resolveDiffRange(input: DiffInput): DiffRange;
