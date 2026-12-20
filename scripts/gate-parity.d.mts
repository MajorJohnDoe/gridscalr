import type { BrowserShard } from "./gate-steps.mjs";

export function parityProblems(overrides?: {
  local?: readonly string[];
  ciFast?: readonly string[];
  fullExtra?: readonly string[];
  ciGuardsFull?: readonly string[];
  browserShards?: readonly BrowserShard[];
  ciPerformance?: readonly string[];
  ciRust?: readonly string[];
  ciDependencies?: readonly string[];
}): string[];
