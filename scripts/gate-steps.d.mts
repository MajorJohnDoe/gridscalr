export interface GateStep {
  readonly id: string;
  readonly name: string;
  readonly tool: "npm" | "cargo";
  readonly args: readonly string[];
  readonly cwd?: string;
  readonly dependsOn?: readonly string[];
  readonly exclusive?: boolean;
  readonly ciJob?: "frontend" | "dependencies" | "rust";
}

export interface GateChannel {
  name: string;
  label: string;
  stepIds: string[];
}

export const GATE_STEPS: readonly GateStep[];
export const LOCAL_STEP_IDS: readonly string[];
export const CI_FAST_STEP_IDS: readonly string[];
export const FULL_EXTRA_STEP_IDS: readonly string[];
export const CI_FULL_FRONTEND_EXTRA_STEP_IDS: readonly string[];
export const CI_DEPENDENCY_STEP_IDS: readonly string[];
export const CI_RUST_STEP_IDS: readonly string[];

export function fullChannelStepIds(): string[];
export function ciFullFrontendStepIds(): string[];
export function getStep(id: string): GateStep;
export function getChannel(name: string): GateChannel;
export function formatStepCommand(step: GateStep): string;
