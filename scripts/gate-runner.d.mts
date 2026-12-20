import type { GateStep } from "./gate-steps.mjs";

export interface GateResult {
  id: string;
  name: string;
  status: "passed" | "failed" | "skipped";
  code: number | null;
  durationMs: number;
  output: string;
  skippedReason?: string;
}

export interface ExecuteOptions {
  execute: (step: GateStep) => Promise<{ code?: number; output?: string }> | { code?: number; output?: string };
  concurrency?: number;
  failFast?: boolean;
  onStart?: (step: GateStep) => void;
  onComplete?: (result: GateResult, step: GateStep) => void;
  now?: () => number;
}

export interface RunGateOptions {
  label?: string;
  concurrency?: number;
  failFast?: boolean;
}

export const ROOT: string;
export function resolveConcurrency(raw: string | number | undefined | null, fallback?: number): number;
export function resolveStepExecution(
  step: GateStep,
  extraArgs?: readonly string[],
): { command: string; args: string[]; cwd: string };
export function executeSteps(steps: readonly GateStep[], options: ExecuteOptions): Promise<GateResult[]>;
export function formatSummary(
  results: readonly GateResult[],
  meta: { label: string; concurrency: number; totalMs: number },
): string;
export function spawnStep(
  step: GateStep,
  extraArgs?: readonly string[],
): Promise<{ code: number; output: string }>;
export function runGateSteps(steps: readonly GateStep[], options?: RunGateOptions): Promise<number>;
export function runGateChannel(name: string, options?: RunGateOptions): Promise<number>;
