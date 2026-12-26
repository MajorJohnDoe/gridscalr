import { t, type MessageKey } from "../../../i18n";
import type { Project, SelectionRef } from "../../../model/types";
import type { TraceExcludedGroup } from "../../schedules";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  takeoffOrderTraceActions,
  type TakeoffOrderActionReason,
  type TakeoffOrderDrawingAction,
  type TakeoffOrderItemTarget,
  type TakeoffOrderObjectAction,
  type TakeoffOrderTrace,
} from "../model/order";

/**
 * Action controls for the Beställning trace inspector. Availability and
 * disabled reasons come only from the pure `takeoffOrderTraceActions`
 * projection; this module renders labels, focusable buttons and localized
 * reason text, forwarding resolved targets/references to the host callbacks.
 */

export interface OrderTraceActionHandlers {
  onShowTakeoffExcluded?: () => void;
  onClearFilters?: () => void;
  onRestoreExcluded?: (refs: readonly SelectionRef[]) => void;
  onReveal?: (target: TakeoffOrderItemTarget) => void;
  onOpenProperties?: (target: TakeoffOrderItemTarget) => void;
  onEditObject?: (action: TakeoffOrderObjectAction) => void;
}

export interface OrderTraceActionState extends OrderTraceActionHandlers {
  readOnly?: boolean;
  /** Existing workspace view-only note id for disabled action reasons. */
  reasonId?: string;
}

const ACTION_REASON_KEYS: Record<TakeoffOrderActionReason, MessageKey> = {
  multiple: "takeoffWorkspace.order.inspector.reason.multiple",
  noVisible: "takeoffWorkspace.order.inspector.reason.noVisible",
  locked: "takeoffWorkspace.order.inspector.reason.locked",
  missing: "takeoffWorkspace.order.inspector.reason.missing",
  staleObject: "takeoffWorkspace.order.inspector.reason.staleObject",
};

interface GroupActionOptions {
  action: string;
  labelText: string;
  ariaLabel: string;
  iconName: string;
  onClick: (() => void) | null;
  disabledReason?: string | null;
  describedBy?: string;
  ghost?: boolean;
}

function groupActionButton(options: GroupActionOptions): HTMLButtonElement | null {
  if (!options.onClick && !options.disabledReason) return null;
  const button = el(
    "button",
    `d-btn is-small tws-order-action takeoff-trace-action${options.ghost ? " is-ghost" : ""}`,
  ) as HTMLButtonElement;
  button.type = "button";
  button.dataset.orderAction = options.action;
  const mark = el("span", "tws-order-action-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(options.iconName, 13);
  button.append(mark, el("span", "tws-order-action-label", options.labelText));
  button.setAttribute("aria-label", options.ariaLabel);
  if (options.disabledReason) {
    button.disabled = true;
    button.title = options.disabledReason;
    if (options.describedBy) button.setAttribute("aria-describedby", options.describedBy);
  } else if (options.onClick) {
    button.addEventListener("click", options.onClick);
  }
  return button;
}

function appendGroupAction(target: HTMLElement, options: GroupActionOptions): void {
  const button = groupActionButton(options);
  if (button) target.append(button);
}

/** Adds the Markups/restore/clear actions valid for one excluded reason group. */
export function appendOrderExcludedActions(
  item: HTMLElement,
  group: TraceExcludedGroup,
  state: OrderTraceActionState,
): void {
  const count = group.entityIds.length || group.refs.length;
  if (group.reason === "excluded" && state.onShowTakeoffExcluded) {
    appendGroupAction(item, {
      action: "show",
      labelText: t("takeoffDialog.trace.showInMarkups"),
      ariaLabel: t("takeoffDialog.trace.showInMarkupsAria", { count }),
      iconName: "markups",
      onClick: () => state.onShowTakeoffExcluded?.(),
      ghost: true,
    });
  }
  if (group.reason === "excluded" && group.refs.length > 0) {
    const readOnly = Boolean(state.readOnly);
    if (readOnly || state.onRestoreExcluded) {
      appendGroupAction(item, {
        action: "restore",
        labelText: t("takeoffDialog.trace.restore"),
        ariaLabel: t("takeoffDialog.trace.restoreAria", { count: group.refs.length }),
        iconName: "undo",
        onClick: readOnly ? null : () => state.onRestoreExcluded?.([...group.refs]),
        disabledReason: readOnly ? t("viewOnly.disabled") : null,
        describedBy: state.reasonId,
      });
    }
  }
  if (group.reason === "filtered" && state.onClearFilters) {
    appendGroupAction(item, {
      action: "clear",
      labelText: t("takeoffDialog.trace.clearFilters"),
      ariaLabel: t("takeoffDialog.trace.clearFiltersAria"),
      iconName: "close",
      onClick: () => state.onClearFilters?.(),
      ghost: true,
    });
  }
}

/** Clear-filters affordance for the filtered-empty inspector state. */
export function renderOrderEmptyClearAction(
  region: HTMLElement,
  state: OrderTraceActionState,
): void {
  if (!state.onClearFilters) return;
  const wrap = el("div", "tws-order-insp-actions tws-order-empty-actions");
  appendGroupAction(wrap, {
    action: "clear",
    labelText: t("takeoffDialog.trace.clearFilters"),
    ariaLabel: t("takeoffDialog.trace.clearFiltersAria"),
    iconName: "close",
    onClick: () => state.onClearFilters?.(),
    ghost: true,
  });
  if (wrap.children.length) region.append(wrap);
}

interface DrawingActionOptions {
  action: string;
  label: string;
  iconName: string;
  resolved: TakeoffOrderDrawingAction;
  callback: ((target: NonNullable<TakeoffOrderDrawingAction["target"]>) => void) | undefined;
  ghost?: boolean;
}

function drawingActionButton(options: DrawingActionOptions): HTMLElement | null {
  const { resolved, callback } = options;
  if (resolved.enabled && (!resolved.target || !callback)) return null;
  if (!resolved.enabled && !resolved.reason) return null;
  const button = el(
    "button",
    `d-btn is-small tws-order-action${options.ghost ? " is-ghost" : ""}`,
  ) as HTMLButtonElement;
  button.type = "button";
  button.dataset.orderAction = options.action;
  const mark = el("span", "tws-order-action-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(options.iconName, 14);
  button.append(mark, el("span", "tws-order-action-label", options.label));
  if (resolved.enabled && resolved.target && callback) {
    const target = resolved.target;
    button.addEventListener("click", () => callback(target));
    return button;
  }
  const reasonText = t(ACTION_REASON_KEYS[resolved.reason!]);
  button.disabled = true;
  button.title = reasonText;
  const reasonId = `tws-order-action-reason-${options.action}`;
  button.setAttribute("aria-describedby", reasonId);
  const reason = el("span", "tws-order-action-reason", reasonText);
  reason.id = reasonId;
  const wrap = el("span", "tws-order-action-wrap");
  wrap.append(button, reason);
  return wrap;
}

function editObjectButton(
  edit: TakeoffOrderObjectAction,
  state: OrderTraceActionState,
): HTMLElement | null {
  if (!edit.visible || !edit.targetId || !edit.label) return null;
  if (edit.enabled && !state.onEditObject) return null;
  if (!edit.enabled && !edit.reason) return null;
  const button = el("button", "d-btn is-small tws-order-action is-ghost") as HTMLButtonElement;
  button.type = "button";
  button.dataset.orderAction = "edit-object";
  const mark = el("span", "tws-order-action-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("layers", 14);
  button.append(
    mark,
    el(
      "span",
      "tws-order-action-label",
      t("takeoffSettings.inspector.editObject", { name: edit.label }),
    ),
  );
  if (edit.enabled) {
    button.addEventListener("click", () => state.onEditObject?.(edit));
    return button;
  }
  const reasonText = t(ACTION_REASON_KEYS[edit.reason!]);
  button.disabled = true;
  button.title = reasonText;
  const reasonId = "tws-order-action-reason-edit-object";
  button.setAttribute("aria-describedby", reasonId);
  const reason = el("span", "tws-order-action-reason", reasonText);
  reason.id = reasonId;
  const wrap = el("span", "tws-order-action-wrap");
  wrap.append(button, reason);
  return wrap;
}

/** Renders the single live drawing/properties and object deep-link actions. */
export function renderOrderTraceActions(
  region: HTMLElement,
  project: Project,
  trace: TakeoffOrderTrace,
  state: OrderTraceActionState,
): void {
  const actions = takeoffOrderTraceActions(project, trace);
  const reveal = drawingActionButton({
    action: "reveal",
    label: t("takeoffWorkspace.inspector.actions.reveal"),
    iconName: "target",
    resolved: actions.reveal,
    callback: state.onReveal,
  });
  const properties = drawingActionButton({
    action: "properties",
    label: t("takeoffWorkspace.inspector.actions.properties"),
    iconName: "sliders",
    resolved: actions.properties,
    callback: state.onOpenProperties,
    ghost: true,
  });
  const edit = editObjectButton(actions.editObject, state);
  const buttons = [reveal, properties, edit].filter(
    (button): button is HTMLElement => button !== null,
  );
  if (!buttons.length) return;
  const group = el("div", "insp-actions tws-order-insp-actions");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("takeoffWorkspace.inspector.actions.aria"));
  group.append(...buttons);
  region.append(group);
}
