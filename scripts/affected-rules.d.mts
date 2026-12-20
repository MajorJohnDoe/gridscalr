export interface AffectedPlan {
  files: string[];
  categories: string[];
  stepIds: string[];
  fallback: boolean;
}

export const AFFECTED_CATEGORY_NAMES: readonly string[];
export const ALL_AFFECTED_STEP_IDS: readonly string[];
export function normalizeChangedPath(file: string): string;
export function classifyAffectedFiles(
  files: readonly string[] | null | undefined,
  options?: { diffFailed?: boolean },
): AffectedPlan;
export function affectedStepIds(
  files: readonly string[] | null | undefined,
  options?: { diffFailed?: boolean },
): string[];
