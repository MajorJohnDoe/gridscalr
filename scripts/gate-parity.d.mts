export function parityProblems(overrides?: {
  local?: readonly string[];
  ciFast?: readonly string[];
  fullExtra?: readonly string[];
  ciFullFrontendExtra?: readonly string[];
  ciRust?: readonly string[];
  ciDependencies?: readonly string[];
}): string[];
