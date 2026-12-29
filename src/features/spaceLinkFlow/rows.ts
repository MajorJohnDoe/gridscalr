import { t, type MessageKey } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import type { SelectionRef } from "../../model/types";
import { el, iconButton } from "../../ui/dom";
import { icon } from "../../ui/icons";
import type {
  SpaceLinkFlowCandidate,
  SpaceLinkFlowConfirmReason,
  SpaceLinkFlowEntry,
  SpaceLinkFlowFlag,
  SpaceLinkFlowMode,
  SpaceLinkFlowReason,
} from "./model";

/** Row builders and localized reason/flag copy for the space link/unlink panel. */

export interface SpaceLinkFlowRowCallbacks {
  onToggle: (ref: SelectionRef) => void;
  onRemove: (ref: SelectionRef) => void;
}

const REASON_KEYS: Record<SpaceLinkFlowReason, MessageKey> = {
  missing: "spaces.problem.measurementNotFound",
  hidden: "spaceLinkFlow.reason.hidden",
  locked: "spaceLinkFlow.reason.locked",
  notArea: "spaces.problem.notArea",
  alreadyLinked: "takeoffWorkspace.spaces.inspector.alreadyLinked",
  notLinked: "takeoffWorkspace.spaces.inspector.notLinked",
  spaceMissing: "spaceLinkFlow.reason.spaceMissing",
};

const FLAG_KEYS: Record<SpaceLinkFlowFlag, MessageKey> = {
  hidden: "takeoffWorkspace.spaces.inspector.flagHidden",
  locked: "takeoffWorkspace.spaces.inspector.flagLocked",
  excluded: "takeoffWorkspace.spaces.inspector.flagExcluded",
  noScale: "takeoffWorkspace.spaces.inspector.flagNoScale",
};

export function spaceLinkFlowReasonText(reason: SpaceLinkFlowReason): string {
  return t(REASON_KEYS[reason]);
}

export function spaceLinkFlowConfirmReasonText(
  mode: SpaceLinkFlowMode,
  reason: SpaceLinkFlowConfirmReason,
): string {
  if (reason === "viewOnly") return t("viewOnly.disabled");
  if (reason === "noEligible") {
    return t(
      mode === "link"
        ? "spaceLinkFlow.reason.noEligibleLink"
        : "spaceLinkFlow.reason.noEligibleUnlink",
    );
  }
  const keys: Record<Exclude<SpaceLinkFlowConfirmReason, "viewOnly" | "noEligible">, MessageKey> = {
    spaceMissing: "spaceLinkFlow.reason.spaceMissing",
    select: "spaceLinkFlow.reason.select",
    noArea: "spaceLinkFlow.reason.noArea",
    ineligibleSelection: "spaceLinkFlow.reason.ineligibleSelection",
  };
  return t(keys[reason]);
}

export function markSpan(className: string, name: string, size = 14): HTMLElement {
  const mark = el("span", className);
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(name, size);
  return mark;
}

function flagPills(flags: readonly SpaceLinkFlowFlag[]): HTMLElement | null {
  if (!flags.length) return null;
  const row = el("span", "space-link-flow-flags");
  for (const flag of flags) {
    row.append(el("span", "space-link-flow-flag", t(FLAG_KEYS[flag])));
  }
  return row;
}

function areaText(entry: Pick<SpaceLinkFlowEntry, "areaM2" | "subtract">): string {
  if (entry.areaM2 === null) return t("spaces.areaMissing");
  const value = t("spaces.areaValue", { area: formatNumber(entry.areaM2, 2) });
  return entry.subtract ? `${t("schedules.value.subtractPrefix")}${value}` : value;
}

function pageText(entry: SpaceLinkFlowEntry): string {
  if (entry.pageNumber <= 0) return t("spaces.pageNone");
  return entry.pageName
    ? t("spaces.pageNamed", { page: entry.pageNumber, name: entry.pageName })
    : t("spaces.pageNumbered", { page: entry.pageNumber });
}

function metaText(entry: SpaceLinkFlowEntry, targetSpaceId: string): string {
  const parts = [pageText(entry), areaText(entry)];
  if (entry.linkedSpaceName && entry.linkedSpaceId !== targetSpaceId) {
    parts.push(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: entry.linkedSpaceName }),
    );
  }
  return parts.join(" · ");
}

export function buildSelectedRow(
  entry: SpaceLinkFlowEntry,
  callbacks: SpaceLinkFlowRowCallbacks,
  targetSpaceId: string,
): HTMLElement {
  const row = el("li", `space-link-flow-selected-row${entry.eligible ? "" : " is-ineligible"}`);
  const main = el("span", "space-link-flow-row-main");
  main.append(
    el("span", "space-link-flow-row-title", entry.label),
    el("span", "space-link-flow-row-meta", metaText(entry, targetSpaceId)),
  );
  const pills = flagPills(entry.flags);
  if (pills) main.append(pills);
  if (!entry.eligible && entry.reason) {
    main.append(el("span", "space-link-flow-row-reason", spaceLinkFlowReasonText(entry.reason)));
  }
  const remove = iconButton(
    icon("close", 13),
    t("spaceLinkFlow.removeAria", { label: entry.label }),
    () => callbacks.onRemove(entry.ref),
    "d-iconbtn sm space-link-flow-remove",
  );
  remove.dataset.flowFocus = `remove:${entry.ref.layerId}:${entry.ref.itemId}`;
  row.append(markSpan("space-link-flow-row-icon", "area"), main, remove);
  return row;
}

export function buildCandidateRow(
  candidate: SpaceLinkFlowCandidate,
  callbacks: SpaceLinkFlowRowCallbacks,
  targetSpaceId: string,
  mode: SpaceLinkFlowMode,
): HTMLButtonElement {
  const button = el(
    "button",
    `space-link-flow-candidate${candidate.selected ? " is-selected" : ""}${
      candidate.eligible ? "" : " is-ineligible"
    }`,
  ) as HTMLButtonElement;
  button.type = "button";
  button.dataset.flowFocus = `toggle:${candidate.ref.layerId}:${candidate.ref.itemId}`;
  button.dataset.spaceLinkCandidate = candidate.ref.itemId;
  button.setAttribute("aria-pressed", String(candidate.selected));
  const iconBox = markSpan(
    "space-link-flow-row-icon",
    candidate.selected ? "check" : mode === "link" ? "plus" : "minus",
    15,
  );
  const main = el("span", "space-link-flow-row-main");
  main.append(
    el("span", "space-link-flow-row-title", candidate.label),
    el("span", "space-link-flow-row-meta", metaText(candidate, targetSpaceId)),
  );
  const pills = flagPills(candidate.flags);
  if (pills) main.append(pills);
  if (!candidate.eligible && candidate.reason) {
    const text = spaceLinkFlowReasonText(candidate.reason);
    const reason = el("span", "space-link-flow-row-reason", text);
    reason.id = `slf-reason-${candidate.ref.layerId}-${candidate.ref.itemId}`;
    button.setAttribute("aria-describedby", reason.id);
    main.append(reason);
    button.disabled = true;
    button.title = text;
  }
  const side = el("span", "space-link-flow-row-side");
  side.append(el("span", "space-link-flow-area-pill", areaText(candidate)));
  button.append(iconBox, main, side);
  if (candidate.eligible) button.addEventListener("click", () => callbacks.onToggle(candidate.ref));
  return button;
}
