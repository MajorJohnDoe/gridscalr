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
 * Movable non-modal floating panel for the drawing-side link/unlink flow. It
 * renders controller state, keeps focus across list updates and clamps its
 * position to the viewport with pointer/pen/touch dragging.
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
  panel.style.zIndex = "1998";
  panel.dataset.spaceLinkFlow = "panel";

  const header = el("div", "space-link-flow-header");
  header.title = t("spaceLinkFlow.dragHint");
  const title = el("h2", "space-link-flow-title");
  title.id = "space-link-flow-title";
  const modeBadge = el("span", "space-link-flow-mode");
  const close = iconButton(
    icon("close", 14),
    t("common.cancel"),
    () => callbacks.onCancel(),
    "d-iconbtn sm space-link-flow-close",
  );
  header.append(markSpan("space-link-flow-grip", "grip", 14), title, modeBadge, close);

  const body = el("div", "space-link-flow-body");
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

  const render = ({ flow, notice }: SpaceLinkFlowPanelRender): void => {
    const active = document.activeElement;
    const hadFocus = active instanceof HTMLElement && panel.contains(active);
    const focusKey =
      hadFocus && active instanceof HTMLElement ? (active.dataset.flowFocus ?? null) : null;
    panel.dataset.mode = flow.mode;
    const spaceLabel = flow.spaceName ?? t("spaceLinkFlow.titleSpaceMissing");
    title.textContent = t(
      flow.spaceExists
        ? flow.mode === "link"
          ? "spaceLinkFlow.titleLink"
          : "spaceLinkFlow.titleUnlink"
        : "spaceLinkFlow.titleSpaceMissing",
      { name: spaceLabel },
    );
    modeBadge.className = `space-link-flow-mode is-${flow.mode}`;
    modeBadge.replaceChildren(
      markSpan("space-link-flow-mode-icon", flow.mode === "link" ? "plus" : "minus", 13),
      el(
        "span",
        "",
        t(flow.mode === "link" ? "spaceLinkFlow.legendLink" : "spaceLinkFlow.legendUnlink"),
      ),
    );

    clear(body);
    const instruction = el(
      "p",
      "space-link-flow-instruction",
      t(flow.mode === "link" ? "spaceLinkFlow.instructionLink" : "spaceLinkFlow.instructionUnlink"),
    );
    instruction.id = "space-link-flow-instruction";
    panel.setAttribute("aria-describedby", instruction.id);
    const live = el("p", `space-link-flow-live${notice?.tone === "warning" ? " is-warning" : ""}`);
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    live.textContent =
      notice?.text ?? t("spaceLinkFlow.selectedCount", { count: flow.selected.length });
    const legend = el("div", "space-link-flow-legend");
    const swatch = el("span", `space-link-flow-swatch is-${flow.mode}`);
    swatch.setAttribute("aria-hidden", "true");
    swatch.append(
      markSpan("space-link-flow-swatch-icon", flow.mode === "link" ? "plus" : "minus", 11),
    );
    legend.append(
      swatch,
      el(
        "span",
        "",
        t(flow.mode === "link" ? "spaceLinkFlow.legendLink" : "spaceLinkFlow.legendUnlink"),
      ),
      el("span", "space-link-flow-swatch is-blocked"),
      el("span", "", t("spaceLinkFlow.legendBlocked")),
    );
    body.append(instruction, live, legend);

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
      for (const entry of flow.selected) {
        list.append(buildSelectedRow(entry, callbacks, flow.targetSpaceId));
      }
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
    body.append(selectedSection);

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
      for (const candidate of flow.candidates) {
        list.append(buildCandidateRow(candidate, callbacks, flow.targetSpaceId));
      }
      bindCandidateNav(list);
      candidatesSection.append(list);
    }
    body.append(candidatesSection);

    const footer = el("div", "space-link-flow-actions");
    const confirm = el(
      "button",
      `d-btn space-link-flow-confirm is-${flow.mode}`,
      t(flow.mode === "link" ? "spaceLinkFlow.confirmLink" : "spaceLinkFlow.confirmUnlink"),
    ) as HTMLButtonElement;
    confirm.type = "button";
    confirm.dataset.flowFocus = "confirm";
    confirm.disabled = !flow.confirmEnabled;
    if (!flow.confirmEnabled && flow.confirmReason) {
      const reason = el(
        "p",
        "space-link-flow-confirm-reason",
        spaceLinkFlowConfirmReasonText(flow.mode, flow.confirmReason),
      );
      reason.id = "space-link-flow-confirm-reason";
      confirm.setAttribute("aria-describedby", reason.id);
      footer.append(reason);
    }
    confirm.addEventListener("click", () => {
      if (!confirm.disabled) callbacks.onConfirm();
    });
    const cancel = el(
      "button",
      "d-btn space-link-flow-cancel",
      t("common.cancel"),
    ) as HTMLButtonElement;
    cancel.type = "button";
    cancel.dataset.flowFocus = "cancel";
    cancel.addEventListener("click", () => callbacks.onCancel());
    footer.append(confirm, cancel);
    body.append(footer);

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
        ? panel.querySelector<HTMLElement>(`[data-flow-focus="${focusKey}"]`)
        : null;
      if (next && !(next instanceof HTMLButtonElement && next.disabled)) {
        next.focus({ preventScroll: true });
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
