import type { SpaceLinkFlowMode } from "./model";

export interface SpaceLinkFlowRestoreOutcome {
  cancelled: boolean;
  spaceId: string;
  mode: SpaceLinkFlowMode;
}

export interface SpaceLinkFlowHost {
  suspendWorkspace?: () => void;
  restoreWorkspace?: (outcome: SpaceLinkFlowRestoreOutcome) => void;
}

let host: SpaceLinkFlowHost = {};

export function configureSpaceLinkFlowHost(next: SpaceLinkFlowHost): void {
  host = { ...next };
}

export function hostSuspend(): void {
  host.suspendWorkspace?.();
}

export function hostRestore(outcome: SpaceLinkFlowRestoreOutcome): void {
  host.restoreWorkspace?.(outcome);
}
