import type {
  TakeoffRowUnderlag,
  TakeoffRowUnderlagItemTarget,
  TakeoffRowUnderlagRevealTarget,
  TakeoffRowUnderlagSpaceTarget,
} from "./underlagTypes";

/**
 * Pure availability projection for the Radens underlag inspector actions. It
 * consumes the L4a2b navigation targets and their live flags; it never
 * rederives targets, quantities or visibility and never mutates the project.
 */

export type TakeoffRowUnderlagActionId = "reveal" | "properties" | "space";

export type TakeoffRowUnderlagActionDisabledReason =
  "missingReveal" | "staleItem" | "stalePage" | "missingProperties" | "missingSpace" | "staleSpace";

export interface TakeoffRowUnderlagRevealAction {
  id: "reveal";
  target: TakeoffRowUnderlagRevealTarget | null;
  enabled: boolean;
  reason: TakeoffRowUnderlagActionDisabledReason | null;
}

export interface TakeoffRowUnderlagPropertiesAction {
  id: "properties";
  target: TakeoffRowUnderlagItemTarget | null;
  enabled: boolean;
  reason: TakeoffRowUnderlagActionDisabledReason | null;
}

export interface TakeoffRowUnderlagSpaceAction {
  id: "space";
  target: TakeoffRowUnderlagSpaceTarget | null;
  enabled: boolean;
  reason: TakeoffRowUnderlagActionDisabledReason | null;
}

export type TakeoffRowUnderlagAction =
  | TakeoffRowUnderlagRevealAction
  | TakeoffRowUnderlagPropertiesAction
  | TakeoffRowUnderlagSpaceAction;

function revealAction(
  target: TakeoffRowUnderlagRevealTarget | null,
): TakeoffRowUnderlagRevealAction {
  if (!target) {
    return { id: "reveal", target: null, enabled: false, reason: "missingReveal" };
  }
  if (!target.live) {
    return {
      id: "reveal",
      target,
      enabled: false,
      reason: target.kind === "item" ? "staleItem" : "stalePage",
    };
  }
  return { id: "reveal", target, enabled: true, reason: null };
}

function propertiesAction(
  target: TakeoffRowUnderlagItemTarget | null,
): TakeoffRowUnderlagPropertiesAction {
  if (!target) {
    return { id: "properties", target: null, enabled: false, reason: "missingProperties" };
  }
  if (!target.live) {
    return { id: "properties", target, enabled: false, reason: "staleItem" };
  }
  return { id: "properties", target, enabled: true, reason: null };
}

function spaceAction(target: TakeoffRowUnderlagSpaceTarget | null): TakeoffRowUnderlagSpaceAction {
  if (!target) {
    return { id: "space", target: null, enabled: false, reason: "missingSpace" };
  }
  if (!target.live) {
    return { id: "space", target, enabled: false, reason: "staleSpace" };
  }
  return { id: "space", target, enabled: true, reason: null };
}

/**
 * Visible actions for one row: reveal always, then Properties for measurement
 * rows or Spaces for space rows. The irrelevant action stays absent so it is
 * never rendered or exposed to accessibility tools.
 */
export function takeoffRowUnderlagActions(
  underlag: Pick<TakeoffRowUnderlag, "source" | "navigation">,
): TakeoffRowUnderlagAction[] {
  const actions: TakeoffRowUnderlagAction[] = [revealAction(underlag.navigation.reveal)];
  actions.push(
    underlag.source === "measurements"
      ? propertiesAction(underlag.navigation.properties)
      : spaceAction(underlag.navigation.space),
  );
  return actions;
}
