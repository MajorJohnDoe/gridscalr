import { t } from "../../i18n";
import { clear, el, iconButton } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { clampPanelPosition } from "../perfMonitor";
import type { SpaceLinkFlowState } from "./model";
import { SPACE_LINK_FLOW_BODY_REASON_ID, renderContent, renderLegend } from "./panelContent";
import { markSpan, spaceLinkFlowConfirmReasonText, type SpaceLinkFlowRowCallbacks } from "./rows";

/**
 * Movable non-modal floating panel for the drawing-side link/unlink flow. The
 * header, live region and footer stay mounted while only the scrollable lists
 * re-render, preserving scroll/focus and language relabelling.
 */

export { spaceLinkFlowConfirmReasonText, spaceLinkFlowReasonText } from "./rows";

export interface SpaceLinkFlowPanelCallbacks extends SpaceLinkFlowRowCallbacks {
  onConfirm: () => void;
  onCancel: () => void;
}

export interface SpaceLinkFlowPanelRender {
  flow: SpaceLinkFlowState;
  notice: { tone: "info" | "warning"; text: string } | null;
}

export interface SpaceLinkFlowPanel {
  element: HTMLElement;
  render: (state: SpaceLinkFlowPanelRender) => void;
  focus: () => void;
  destroy: () => void;
}

export function createSpaceLinkFlowPanel(
  callbacks: SpaceLinkFlowPanelCallbacks,
): SpaceLinkFlowPanel {
  const panel = el("div", "space-link-flow-panel") as HTMLElement;
  panel.tabIndex = -1;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-labelledby", "space-link-flow-title");
  panel.setAttribute("aria-describedby", "space-link-flow-instruction space-link-flow-hint");
  panel.style.zIndex = "1998";
  panel.dataset.spaceLinkFlow = "panel";

  const header = el("div", "space-link-flow-header");
  const title = el("h2", "space-link-flow-title");
  title.id = "space-link-flow-title";
  const close = iconButton(
    icon("close", 14),
    t("spaceLinkFlow.closeAria"),
    () => callbacks.onCancel(),
    "d-iconbtn space-link-flow-close",
  );
  close.dataset.flowFocus = "close";
  header.append(title, close);

  const body = el("div", "space-link-flow-body");
  const top = el("div", "space-link-flow-top");
  const modeBadge = el("span", "space-link-flow-mode");
  const instruction = el("p", "space-link-flow-instruction");
  instruction.id = "space-link-flow-instruction";
  const live = el("p", "space-link-flow-live");
  live.id = "space-link-flow-live";
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  live.setAttribute("aria-atomic", "true");
  const legend = el("div", "space-link-flow-legend");
  const hint = el("p", "space-link-flow-hint");
  hint.id = "space-link-flow-hint";
  top.append(modeBadge, instruction, live, legend, hint);

  const scroll = el("div", "space-link-flow-scroll");
  const footer = el("div", "space-link-flow-actions");
  const reason = el("p", "space-link-flow-confirm-reason");
  reason.id = "space-link-flow-confirm-reason";
  reason.hidden = true;
  const actionRow = el("div", "space-link-flow-action-row");
  const cancel = el("button", "d-btn is-ghost space-link-flow-cancel", t("common.cancel"));
  cancel.type = "button";
  cancel.dataset.flowFocus = "cancel";
  cancel.addEventListener("click", () => callbacks.onCancel());
  const confirm = el("button", "d-btn space-link-flow-confirm");
  confirm.type = "button";
  confirm.dataset.flowFocus = "confirm";
  confirm.addEventListener("click", () => {
    if (!confirm.disabled) callbacks.onConfirm();
  });
  actionRow.append(cancel, confirm);
  footer.append(reason, actionRow);
  body.append(top, scroll, footer);
  panel.append(header, body);
  document.body.append(panel);

  const coarseQuery =
    typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)") : null;
  const updateHint = (): void => {
    hint.textContent = t(
      coarseQuery?.matches ? "spaceLinkFlow.touchHint" : "spaceLinkFlow.keyboardHint",
    );
  };
  coarseQuery?.addEventListener?.("change", updateHint);

  let position = { x: 0, y: 0 };
  let dragOffset: { x: number; y: number } | null = null;
  let placed = false;
  const clamp = (next: { x: number; y: number }) => {
    const rect = panel.getBoundingClientRect();
    const width = rect.width || panel.offsetWidth || 360;
    const height = rect.height || panel.offsetHeight || 480;
    return clampPanelPosition(
      next,
      { width, height },
      { width: window.innerWidth, height: window.innerHeight },
      8,
    );
  };
  const applyPosition = () => {
    panel.style.left = `${Math.round(position.x)}px`;
    panel.style.top = `${Math.round(position.y)}px`;
  };
  const TOAST_MIN_SPACE = 140;
  const placeToasts = () => {
    const rect = panel.getBoundingClientRect();
    const width = rect.width || panel.offsetWidth || 360;
    const height = rect.height || panel.offsetHeight || 480;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const freeLeft = Math.max(0, position.x - 8);
    const freeRight = Math.max(0, viewportWidth - (position.x + width) - 8);
    const freeAbove = Math.max(0, position.y - 8);
    const freeBelow = Math.max(0, viewportHeight - (position.y + height) - 8);
    const horizontal = freeLeft >= freeRight ? "left" : "right";
    const vertical = freeAbove > freeBelow ? "top" : "bottom";
    const verticalFits = freeAbove >= TOAST_MIN_SPACE || freeBelow >= TOAST_MIN_SPACE;
    const horizontalRoom = (horizontal === "left" ? freeLeft : freeRight) - 16;
    const widthLimit = verticalFits ? 380 : Math.max(160, Math.min(380, horizontalRoom));
    document.body.dataset.spaceLinkFlowToastX = horizontal;
    document.body.dataset.spaceLinkFlowToastY = vertical;
    document.body.style.setProperty("--space-link-flow-toast-width", `${widthLimit}px`);
  };
  const layoutPanel = () => {
    if (!placed) return;
    position = clamp(position);
    applyPosition();
    placeToasts();
  };
  const onResize = () => layoutPanel();
  const onDragDown = (event: PointerEvent) => {
    if ((event.target as HTMLElement | null)?.closest("button")) return;
    event.preventDefault();
    dragOffset = { x: event.clientX - position.x, y: event.clientY - position.y };
    header.setPointerCapture?.(event.pointerId);
  };
  const onDragMove = (event: PointerEvent) => {
    if (!dragOffset) return;
    position = clamp({ x: event.clientX - dragOffset.x, y: event.clientY - dragOffset.y });
    applyPosition();
    placeToasts();
  };
  const onDragEnd = (event: PointerEvent) => {
    dragOffset = null;
    if (header.hasPointerCapture?.(event.pointerId)) header.releasePointerCapture(event.pointerId);
  };
  header.addEventListener("pointerdown", onDragDown);
  header.addEventListener("pointermove", onDragMove);
  header.addEventListener("pointerup", onDragEnd);
  header.addEventListener("pointercancel", onDragEnd);
  window.addEventListener("resize", onResize);
  const resizeObserver =
    typeof ResizeObserver === "function" ? new ResizeObserver(() => layoutPanel()) : null;
  resizeObserver?.observe(panel);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return;
    if (event.ctrlKey || event.metaKey) return;
    if ((event.key === "PageUp" || event.key === "PageDown") && !event.altKey) return;
    if (
      (event.code === "Space" || event.key === " ") &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      return;
    }
    event.stopPropagation();
  });

  const render = ({ flow, notice }: SpaceLinkFlowPanelRender): void => {
    const activeElement = document.activeElement;
    const hadFocus = activeElement instanceof HTMLElement && panel.contains(activeElement);
    const focusKey =
      hadFocus && activeElement instanceof HTMLElement
        ? (activeElement.dataset.flowFocus ?? null)
        : null;
    const oldFocus = [...panel.querySelectorAll<HTMLElement>("[data-flow-focus]")];
    const oldRemove = oldFocus.filter((node) => node.dataset.flowFocus?.startsWith("remove:"));
    const oldRemoveIndex =
      activeElement instanceof HTMLElement ? oldRemove.indexOf(activeElement) : -1;
    const scrollTop = scroll.scrollTop;
    const scrollLeft = scroll.scrollLeft;
    panel.dataset.mode = flow.mode;

    header.title = t("spaceLinkFlow.dragHint");
    title.textContent = t(
      flow.spaceExists
        ? flow.mode === "link"
          ? "spaceLinkFlow.titleLink"
          : "spaceLinkFlow.titleUnlink"
        : "spaceLinkFlow.titleSpaceMissing",
      { name: flow.spaceName ?? t("spaceLinkFlow.titleSpaceMissing") },
    );
    close.title = t("spaceLinkFlow.closeAria");
    close.setAttribute("aria-label", t("spaceLinkFlow.closeAria"));
    modeBadge.className = `space-link-flow-mode is-${flow.mode}`;
    modeBadge.replaceChildren(
      markSpan("space-link-flow-mode-icon", flow.mode === "link" ? "plus" : "minus", 13),
      el(
        "span",
        "",
        t(flow.mode === "link" ? "spaceLinkFlow.legendLink" : "spaceLinkFlow.legendUnlink"),
      ),
    );
    instruction.textContent = t(
      flow.mode === "link" ? "spaceLinkFlow.instructionLink" : "spaceLinkFlow.instructionUnlink",
    );
    live.className = `space-link-flow-live${notice?.tone === "warning" ? " is-warning" : ""}`;
    live.textContent =
      notice?.text ?? t("spaceLinkFlow.selectedCount", { count: flow.selected.length });
    renderLegend(legend, flow);
    updateHint();

    clear(scroll);
    renderContent(scroll, flow, callbacks);
    scroll.scrollTop = scrollTop;
    scroll.scrollLeft = scrollLeft;

    confirm.className = `d-btn space-link-flow-confirm ${
      flow.mode === "link" ? "is-primary" : "is-solid-danger"
    }`;
    confirm.disabled = !flow.confirmEnabled;
    confirm.textContent = t(
      flow.mode === "link" ? "spaceLinkFlow.confirmLink" : "spaceLinkFlow.confirmUnlink",
    );
    const bodyExplains =
      !flow.confirmEnabled &&
      (flow.confirmReason === "noArea" || flow.confirmReason === "noEligible") &&
      flow.emptyReason !== null;
    if (bodyExplains) {
      reason.hidden = true;
      reason.textContent = "";
      confirm.setAttribute("aria-describedby", SPACE_LINK_FLOW_BODY_REASON_ID);
    } else if (!flow.confirmEnabled && flow.confirmReason) {
      reason.hidden = false;
      reason.textContent = spaceLinkFlowConfirmReasonText(flow.mode, flow.confirmReason);
      confirm.setAttribute("aria-describedby", reason.id);
    } else {
      reason.hidden = true;
      reason.textContent = "";
      confirm.removeAttribute("aria-describedby");
    }
    cancel.textContent = t("common.cancel");

    if (!placed) {
      placed = true;
      position = clamp({
        x: window.innerWidth - 376,
        y: Math.min(72, Math.max(8, window.innerHeight - 480 - 96)),
      });
    }
    layoutPanel();
    if (hadFocus) {
      const nodes = [...panel.querySelectorAll<HTMLElement>("[data-flow-focus]")];
      let next = focusKey
        ? (nodes.find((node) => node.dataset.flowFocus === focusKey) ?? null)
        : null;
      if (next instanceof HTMLButtonElement && next.disabled) next = null;
      if (!next && focusKey?.startsWith("remove:")) {
        const removes = nodes.filter((node) => node.dataset.flowFocus?.startsWith("remove:"));
        const picked =
          removes.length && oldRemoveIndex >= 0
            ? removes[Math.min(oldRemoveIndex, removes.length - 1)]
            : null;
        next = picked ?? null;
        if (!next) {
          const toggleKey = `toggle:${focusKey.slice("remove:".length)}`;
          const toggle = nodes.find((node) => node.dataset.flowFocus === toggleKey);
          if (toggle && !(toggle instanceof HTMLButtonElement && toggle.disabled)) {
            next = toggle;
          }
        }
        if (!next) next = !confirm.disabled ? confirm : close;
      }
      if (!next && focusKey) next = close;
      if (next) {
        next.focus({ preventScroll: true });
        next.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      } else {
        panel.focus({ preventScroll: true });
      }
    }
  };

  return {
    element: panel,
    render,
    focus: () => panel.focus({ preventScroll: true }),
    destroy: () => {
      coarseQuery?.removeEventListener?.("change", updateHint);
      header.removeEventListener("pointerdown", onDragDown);
      header.removeEventListener("pointermove", onDragMove);
      header.removeEventListener("pointerup", onDragEnd);
      header.removeEventListener("pointercancel", onDragEnd);
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
      delete document.body.dataset.spaceLinkFlowToastX;
      delete document.body.dataset.spaceLinkFlowToastY;
      document.body.style.removeProperty("--space-link-flow-toast-width");
      panel.remove();
    },
  };
}
