import { t } from "../../i18n";
import { clear, el, iconButton } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { clampPanelPosition } from "../perfMonitor";
import type { SpaceLinkFlowState } from "./model";
import {
  buildCandidateRow,
  buildSelectedRow,
  markSpan,
  spaceLinkFlowConfirmReasonText,
  type SpaceLinkFlowRowCallbacks,
} from "./rows";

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
  const onResize = () => {
    position = clamp(position);
    applyPosition();
  };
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
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return;
    if (event.ctrlKey || event.metaKey) return;
    if ((event.key === "PageUp" || event.key === "PageDown") && !event.altKey) return;
    event.stopPropagation();
  });

  const bindCandidateNav = (list: HTMLElement) => {
    list.addEventListener("keydown", (event) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const choices = [...list.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (!choices.length) return;
      event.preventDefault();
      const active = choices.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? choices.length - 1
            : event.key === "ArrowDown"
              ? active < 0
                ? 0
                : (active + 1) % choices.length
              : active < 0
                ? choices.length - 1
                : (active - 1 + choices.length) % choices.length;
      choices[next].focus({ preventScroll: true });
    });
  };

  const renderLegend = (flow: SpaceLinkFlowState) => {
    clear(legend);
    const swatch = el("span", `space-link-flow-swatch is-${flow.mode}`);
    swatch.setAttribute("aria-hidden", "true");
    swatch.append(
      markSpan("space-link-flow-swatch-icon", flow.mode === "link" ? "plus" : "minus", 11),
    );
    const blocked = el("span", "space-link-flow-swatch is-blocked");
    blocked.setAttribute("aria-hidden", "true");
    legend.append(
      swatch,
      el(
        "span",
        "",
        t(flow.mode === "link" ? "spaceLinkFlow.legendLink" : "spaceLinkFlow.legendUnlink"),
      ),
      blocked,
      el("span", "", t("spaceLinkFlow.legendBlocked")),
    );
  };

  const renderContent = (flow: SpaceLinkFlowState) => {
    const selectedSection = el("section", "space-link-flow-section space-link-flow-selected");
    selectedSection.append(
      el(
        "h3",
        "space-link-flow-section-title",
        t("spaceLinkFlow.selectedTitle", { count: flow.selected.length }),
      ),
    );
    if (!flow.selected.length) {
      selectedSection.append(el("p", "space-link-flow-empty", t("spaceLinkFlow.selectedEmpty")));
    } else {
      const list = el("ul", "space-link-flow-selected-list");
      for (const entry of flow.selected)
        list.append(buildSelectedRow(entry, callbacks, flow.targetSpaceId));
      selectedSection.append(list);
    }
    if (flow.ineligibleSelectedCount > 0) {
      selectedSection.append(
        el(
          "p",
          "space-link-flow-skip-hint",
          t("spaceLinkFlow.skippedHint", { count: flow.ineligibleSelectedCount }),
        ),
      );
    }
    scroll.append(selectedSection);

    const candidatesSection = el("section", "space-link-flow-section space-link-flow-candidates");
    candidatesSection.append(
      el(
        "h3",
        "space-link-flow-section-title",
        t("spaceLinkFlow.candidatesTitle", { page: flow.pageNumber }),
      ),
    );
    if (!flow.candidates.length) {
      candidatesSection.append(el("p", "space-link-flow-empty", t("spaceLinkFlow.noCandidates")));
    } else if (flow.emptyReason === "noneEligible") {
      candidatesSection.append(
        el(
          "p",
          "space-link-flow-empty space-link-flow-no-eligible",
          t(
            flow.mode === "link"
              ? "spaceLinkFlow.noEligibleLink"
              : "spaceLinkFlow.noEligibleUnlink",
          ),
        ),
      );
    }
    if (flow.candidates.length) {
      const list = el("div", "space-link-flow-candidate-list");
      list.setAttribute("role", "group");
      list.setAttribute(
        "aria-label",
        t("spaceLinkFlow.candidatesTitle", { page: flow.pageNumber }),
      );
      let unavailableHeading = false;
      const unavailableCount = flow.candidates.filter((entry) => !entry.eligible).length;
      for (const candidate of flow.candidates) {
        if (!candidate.eligible && !unavailableHeading && unavailableCount > 0) {
          unavailableHeading = true;
          list.append(
            el(
              "p",
              "space-link-flow-group-title",
              t("spaceLinkFlow.unavailableTitle", { count: unavailableCount }),
            ),
          );
        }
        list.append(buildCandidateRow(candidate, callbacks, flow.targetSpaceId));
      }
      bindCandidateNav(list);
      candidatesSection.append(list);
    }
    scroll.append(candidatesSection);
  };

  const render = ({ flow, notice }: SpaceLinkFlowPanelRender): void => {
    const activeElement = document.activeElement;
    const hadFocus = activeElement instanceof HTMLElement && panel.contains(activeElement);
    const focusKey =
      hadFocus && activeElement instanceof HTMLElement
        ? (activeElement.dataset.flowFocus ?? null)
        : null;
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
    renderLegend(flow);
    hint.textContent = t("spaceLinkFlow.keyboardHint");

    clear(scroll);
    renderContent(flow);
    scroll.scrollTop = scrollTop;
    scroll.scrollLeft = scrollLeft;

    confirm.className = `d-btn space-link-flow-confirm ${
      flow.mode === "link" ? "is-primary" : "is-solid-danger"
    }`;
    confirm.disabled = !flow.confirmEnabled;
    confirm.textContent = t(
      flow.mode === "link" ? "spaceLinkFlow.confirmLink" : "spaceLinkFlow.confirmUnlink",
    );
    if (!flow.confirmEnabled && flow.confirmReason) {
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
      applyPosition();
    }
    if (hadFocus) {
      const next = focusKey
        ? [...panel.querySelectorAll<HTMLElement>("[data-flow-focus]")].find(
            (node) => node.dataset.flowFocus === focusKey,
          )
        : null;
      if (next && !(next instanceof HTMLButtonElement && next.disabled)) {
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
      header.removeEventListener("pointerdown", onDragDown);
      header.removeEventListener("pointermove", onDragMove);
      header.removeEventListener("pointerup", onDragEnd);
      header.removeEventListener("pointercancel", onDragEnd);
      window.removeEventListener("resize", onResize);
      panel.remove();
    },
  };
}
