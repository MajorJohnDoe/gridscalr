export interface GateStep {
  readonly id: string;
  readonly name: string;
  readonly tool: "npm" | "cargo";
  readonly args: readonly string[];
  readonly cwd?: string;
  readonly dependsOn?: readonly string[];
  readonly exclusive?: boolean;
  readonly ciJob?: string;
}

export interface GateChannel {
  name: string;
  label: string;
  stepIds: string[];
}

export interface BrowserShard {
  readonly id: string;
  readonly job: string;
  readonly channel: string;
  readonly name: string;
  readonly stepIds: readonly string[];
}

export const GATE_STEPS: readonly GateStep[];
export const LOCAL_STEP_IDS: readonly string[];
export const CI_FAST_STEP_IDS: readonly string[];
export const FULL_EXTRA_STEP_IDS: readonly string[];
export const CI_FRONTEND_GUARDS_JOB_ID: string;
export const CI_PERFORMANCE_JOB_ID: string;
export const CI_FRONTEND_JOB_IDS: readonly string[];
export const CI_BROWSER_SHARDS: readonly BrowserShard[];
export const CI_BROWSER_SHARD_JOB_IDS: readonly string[];
export const CI_BROWSER_STEP_IDS: readonly string[];
export const CI_GUARDS_FULL_EXTRA_STEP_IDS: readonly string[];
export const CI_GUARDS_FULL_STEP_IDS: readonly string[];
export const CI_PERFORMANCE_STEP_IDS: readonly string[];
export const CI_FULL_FRONTEND_EXTRA_STEP_IDS: readonly string[];
export const CI_DEPENDENCY_STEP_IDS: readonly string[];
export const CI_RUST_STEP_IDS: readonly string[];

export function fullChannelStepIds(): string[];
export function getStep(id: string): GateStep;
export function getChannel(name: string): GateChannel;
export function formatStepCommand(step: GateStep): string;
