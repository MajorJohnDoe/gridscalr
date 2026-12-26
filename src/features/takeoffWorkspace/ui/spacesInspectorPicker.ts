import { t } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { SelectionRef } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { applySpaceControlState } from "../../spaces";
import type {
  TakeoffSpaceInspectorCandidate,
  TakeoffSpaceInspectorEntryContext,
  TakeoffSpaceInspectorModel,
} from "../model/spaceInspector";

/** Transient Utrymmen inspector picker; listeners and state clean up on close/render/dispose. */

export interface SpacesInspectorPickerState {
  readOnly: boolean;
  reasonId?: string;
}

const cleanups = new WeakMap<HTMLElement, () => void>();
let sequence = 0;

export function disposeSpacesInspectorPicker(container: HTMLElement): void {
  const cleanup = cleanups.get(container);
  if (!cleanup) return;
  cleanups.delete(container);
  cleanup();
}

export function areaText(areaM2: number | null, subtract: boolean): string {
  if (areaM2 === null) return t("spaces.areaMissing");
  const value = t("spaces.areaValue", { area: formatNumber(areaM2, 2) });
  return subtract ? `${t("schedules.value.subtractPrefix")}${value}` : value;
}

export function entryMetaText(entry: TakeoffSpaceInspectorEntryContext): string {
  const page =
    entry.pageNumber <= 0
      ? t("spaces.pageNone")
      : entry.pageName
        ? t("spaces.pageNamed", { page: entry.pageNumber, name: entry.pageName })
        : t("spaces.pageNumbered", { page: entry.pageNumber });
  const parts = [page];
  if (entry.categoryName) {
    parts.push(t("takeoffWorkspace.inspector.partCategory", { value: entry.categoryName }));
  }
  if (entry.room) parts.push(t("takeoffWorkspace.inspector.partRoom", { value: entry.room }));
  return parts.join(" · ");
}

function candidateMeta(candidate: TakeoffSpaceInspectorCandidate): string {
  const parts = [entryMetaText(candidate)];
  if (candidate.areaM2 !== null) parts.push(areaText(candidate.areaM2, candidate.subtract));
  if (candidate.linkedSpaceName) {
    parts.push(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: candidate.linkedSpaceName }),
    );
  }
  if (!candidate.visible) parts.push(t("takeoffWorkspace.spaces.inspector.flagHidden"));
  if (candidate.areaM2 === null) parts.push(t("takeoffWorkspace.spaces.inspector.flagNoScale"));
  return parts.join(" · ");
}

export function renderSpacesInspectorPicker(
  container: HTMLElement,
  model: TakeoffSpaceInspectorModel,
  state: SpacesInspectorPickerState,
  onLink: (spaceId: string, ref: SelectionRef) => void,
): void {
  const wrap = el("div", "tws-spaces-insp-picker-wrap");
  const toggle = el("button", "d-btn is-small tws-spaces-insp-picker-toggle") as HTMLButtonElement;
  toggle.type = "button";
  toggle.dataset.spaceInspectorPickerToggle = "true";
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");
  const mark = el("span", "tws-spaces-insp-toggle-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("plus", 14);
  toggle.append(mark, el("span", "", t("takeoffWorkspace.spaces.inspector.linkMeasurement")));
  if (state.readOnly) {
    let reasonId = state.reasonId;
    if (!reasonId) {
      reasonId = `tws-space-insp-reason-${++sequence}`;
      const reason = el("span", "tws-space-live tws-spaces-insp-reason", t("viewOnly.disabled"));
      reason.id = reasonId;
      wrap.append(reason);
    }
    applySpaceControlState(toggle, false, true, reasonId);
    wrap.append(toggle);
    container.append(wrap);
    return;
  }
  const menu = el("div", "d-picker tws-spaces-insp-picker-menu");
  menu.id = `tws-space-insp-menu-${++sequence}`;
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", t("takeoffWorkspace.spaces.inspector.pickerTitle"));
  menu.hidden = true;
  menu.append(el("div", "insp-section-title", t("takeoffWorkspace.spaces.inspector.pickerTitle")));
  toggle.setAttribute("aria-controls", menu.id);
  let open = false;
  let documentCleanup: (() => void) | null = null;
  const cleanup = (): void => {
    documentCleanup?.();
    documentCleanup = null;
    open = false;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (cleanups.get(container) === cleanup) cleanups.delete(container);
  };
  const choices: HTMLButtonElement[] = [];
  const choose = (ref: SelectionRef): void => {
    const hadFocusInside = wrap.contains(document.activeElement);
    cleanup();
    onLink(model.spaceId, ref);
    if (!hadFocusInside) return;
    const next = container.querySelector<HTMLButtonElement>("[data-space-inspector-picker-toggle]");
    if (next && !next.disabled) next.focus({ preventScroll: true });
    else container.querySelector<HTMLElement>("[data-space-inspector-heading]")?.focus();
  };
  if (!model.candidates.length) {
    menu.append(
      el(
        "p",
        "d-empty-inline tws-spaces-insp-empty tws-spaces-insp-picker-empty",
        t("takeoffWorkspace.spaces.inspector.noCandidates"),
      ),
    );
  }
  for (const candidate of model.candidates) {
    const button = el("button", "pick-item tws-spaces-insp-option") as HTMLButtonElement;
    button.type = "button";
    button.dataset.spaceInspectorCandidateItem = candidate.ref.itemId;
    const optionIcon = el("span", "tws-spaces-insp-option-icon");
    optionIcon.setAttribute("aria-hidden", "true");
    optionIcon.innerHTML = icon("area", 14);
    const text = el("span", "tws-spaces-insp-option-text");
    text.append(
      el("span", "d-row-title tws-spaces-insp-option-label", candidate.label),
      el("span", "d-row-help tws-spaces-insp-option-context", candidateMeta(candidate)),
    );
    button.append(optionIcon, text);
    button.addEventListener("click", () => choose(candidate.ref));
    choices.push(button);
    menu.append(button);
  }
  const onDocPointer = (event: PointerEvent): void => {
    if (open && !wrap.contains(event.target as Node)) cleanup();
  };
  const onDocKey = (event: KeyboardEvent): void => {
    if (!open || event.key !== "Escape") return;
    event.preventDefault();
    cleanup();
    if (toggle.isConnected) toggle.focus({ preventScroll: true });
  };
  toggle.addEventListener("click", () => {
    if (open) {
      cleanup();
      return;
    }
    if (toggle.disabled || !menu.isConnected) return;
    open = true;
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", onDocPointer, true);
    document.addEventListener("keydown", onDocKey);
    documentCleanup = () => {
      document.removeEventListener("pointerdown", onDocPointer, true);
      document.removeEventListener("keydown", onDocKey);
    };
    cleanups.set(container, cleanup);
    choices[0]?.focus({ preventScroll: true });
  });
  menu.addEventListener("keydown", (event) => {
    if (!choices.length) return;
    const key = event.key;
    if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const activeIndex = choices.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (key === "End") next = choices.length - 1;
    else if (key === "ArrowDown") next = (activeIndex + 1) % choices.length;
    else if (key === "ArrowUp") next = (activeIndex - 1 + choices.length) % choices.length;
    choices[next].focus({ preventScroll: true });
  });
  wrap.append(toggle, menu);
  container.append(wrap);
}
