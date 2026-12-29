import { t } from "../../i18n";
import { el } from "../../ui/dom";
import type { SpaceLinkFlowState } from "./model";
import {
  buildCandidateRow,
  buildSelectedRow,
  markSpan,
  type SpaceLinkFlowRowCallbacks,
} from "./rows";

/**
 * Panel legend, selected/candidate lists and their keyboard navigation. The
 * persistent panel skeleton lives in `ui.ts`; this module only owns the
 * scrollable content re-rendered into it.
 */

export const SPACE_LINK_FLOW_BODY_REASON_ID = "space-link-flow-body-reason";

function bindCandidateNav(list: HTMLElement): void {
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
}

export function renderLegend(legend: HTMLElement, flow: SpaceLinkFlowState): void {
  legend.replaceChildren();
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
}

export function renderContent(
  scroll: HTMLElement,
  flow: SpaceLinkFlowState,
  callbacks: SpaceLinkFlowRowCallbacks,
): void {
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
    const empty = el("p", "space-link-flow-empty", t("spaceLinkFlow.noCandidates"));
    empty.id = SPACE_LINK_FLOW_BODY_REASON_ID;
    candidatesSection.append(empty);
  } else if (flow.emptyReason === "noneEligible") {
    const empty = el(
      "p",
      "space-link-flow-empty space-link-flow-no-eligible",
      t(flow.mode === "link" ? "spaceLinkFlow.noEligibleLink" : "spaceLinkFlow.noEligibleUnlink"),
    );
    empty.id = SPACE_LINK_FLOW_BODY_REASON_ID;
    candidatesSection.append(empty);
  }
  if (flow.candidates.length) {
    const list = el("div", "space-link-flow-candidate-list");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", t("spaceLinkFlow.candidatesTitle", { page: flow.pageNumber }));
    let unavailableHeading = false;
    const unavailableCount = flow.candidates.filter((entry) => !entry.eligible).length;
    for (const candidate of flow.candidates) {
      if (!candidate.eligible && !unavailableHeading && unavailableCount > 0) {
        unavailableHeading = true;
        list.append(
          el(
            "h4",
            "space-link-flow-group-title",
            t("spaceLinkFlow.unavailableTitle", { count: unavailableCount }),
          ),
        );
      }
      list.append(buildCandidateRow(candidate, callbacks, flow.targetSpaceId, flow.mode));
    }
    bindCandidateNav(list);
    candidatesSection.append(list);
  }
  scroll.append(candidatesSection);
}
