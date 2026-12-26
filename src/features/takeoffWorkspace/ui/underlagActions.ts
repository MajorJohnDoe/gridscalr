import { t, type MessageKey } from "../../../i18n";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  takeoffRowUnderlagActions,
  type TakeoffRowUnderlagAction,
  type TakeoffRowUnderlagActionDisabledReason,
  type TakeoffRowUnderlagActionId,
} from "../model/underlagActions";
import type {
  TakeoffRowUnderlag,
  TakeoffRowUnderlagItemTarget,
  TakeoffRowUnderlagRevealTarget,
  TakeoffRowUnderlagSpaceTarget,
} from "../model/underlagTypes";

/**
 * DOM rendering for the Radens underlag inspector actions. Availability and
 * disabled reasons come from the pure L4a2b action projection; clicks only
 * forward the already-resolved target to the host callbacks.
 */

export interface UnderlagActionHandlers {
  onReveal?: (target: TakeoffRowUnderlagRevealTarget) => void;
  onOpenProperties?: (target: TakeoffRowUnderlagItemTarget) => void;
  onOpenSpace?: (target: TakeoffRowUnderlagSpaceTarget) => void;
}

interface ActionPresentation {
  labelKey: MessageKey;
  icon: string;
  ghost: boolean;
}

const ACTION_PRESENTATION: Record<TakeoffRowUnderlagActionId, ActionPresentation> = {
  reveal: { labelKey: "takeoffWorkspace.inspector.actions.reveal", icon: "target", ghost: false },
  properties: {
    labelKey: "takeoffWorkspace.inspector.actions.properties",
    icon: "sliders",
    ghost: true,
  },
  space: { labelKey: "takeoffWorkspace.inspector.actions.space", icon: "layout", ghost: true },
};

const REASON_KEYS: Record<TakeoffRowUnderlagActionDisabledReason, MessageKey> = {
  missingReveal: "takeoffWorkspace.inspector.actions.reason.missingReveal",
  staleItem: "takeoffWorkspace.inspector.actions.reason.staleItem",
  stalePage: "takeoffWorkspace.inspector.actions.reason.stalePage",
  missingProperties: "takeoffWorkspace.inspector.actions.reason.missingProperties",
  missingSpace: "takeoffWorkspace.inspector.actions.reason.missingSpace",
  staleSpace: "takeoffWorkspace.inspector.actions.reason.staleSpace",
};

function invoke(action: TakeoffRowUnderlagAction, handlers: UnderlagActionHandlers): void {
  if (!action.enabled || !action.target) return;
  if (action.id === "reveal") {
    handlers.onReveal?.(action.target);
    return;
  }
  if (action.id === "properties") {
    handlers.onOpenProperties?.(action.target);
    return;
  }
  handlers.onOpenSpace?.(action.target);
}

export function renderUnderlagActions(
  container: HTMLElement,
  underlag: TakeoffRowUnderlag,
  handlers: UnderlagActionHandlers,
): void {
  const actions = takeoffRowUnderlagActions(underlag);
  const group = el("div", "insp-actions tws-underlag-actions");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("takeoffWorkspace.inspector.actions.aria"));
  for (const action of actions) {
    const presentation = ACTION_PRESENTATION[action.id];
    const button = el(
      "button",
      `d-btn is-small tws-underlag-action${presentation.ghost ? " is-ghost" : ""}`,
    ) as HTMLButtonElement;
    button.type = "button";
    button.dataset.underlagAction = action.id;
    const mark = el("span", "tws-underlag-action-icon");
    mark.setAttribute("aria-hidden", "true");
    mark.innerHTML = icon(presentation.icon, 14);
    button.append(mark, el("span", "tws-underlag-action-label", t(presentation.labelKey)));
    if (!action.enabled || !action.target) {
      button.disabled = true;
      if (action.reason) {
        const reasonText = t(REASON_KEYS[action.reason]);
        const reasonId = `tws-underlag-action-reason-${action.id}`;
        button.title = reasonText;
        button.setAttribute("aria-describedby", reasonId);
        const reason = el("span", "tws-underlag-action-reason", reasonText);
        reason.id = reasonId;
        group.append(button, reason);
        continue;
      }
      group.append(button);
      continue;
    }
    button.addEventListener("click", () => invoke(action, handlers));
    group.append(button);
  }
  container.append(group);
}
