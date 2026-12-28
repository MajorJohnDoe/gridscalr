import { t } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { SelectionRef } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { openDlg } from "../../dialogHost";
import { applySpaceControlState } from "../../spaces";
import type {
  TakeoffSpaceInspectorCandidate,
  TakeoffSpaceInspectorEntryContext,
  TakeoffSpaceInspectorModel,
} from "../model/spaceInspector";

/**
 * Transient Utrymmen link-measurement picker. The candidate list opens in the
 * shared non-modal dialog shell so it is not constrained by the narrow
 * inspector; listeners and state clean up on close, rerender or dispose.
 */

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

function candidateContext(candidate: TakeoffSpaceInspectorCandidate): string {
  const parts = [entryMetaText(candidate)];
  if (candidate.linkedSpaceName) {
    parts.push(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: candidate.linkedSpaceName }),
    );
  }
  if (!candidate.visible) parts.push(t("takeoffWorkspace.spaces.inspector.flagHidden"));
  if (candidate.areaM2 === null) parts.push(t("takeoffWorkspace.spaces.inspector.flagNoScale"));
  return parts.join(" · ");
}

function candidateRow(
  candidate: TakeoffSpaceInspectorCandidate,
  onChoose: (ref: SelectionRef) => void,
  autofocus: boolean,
): HTMLButtonElement {
  const button = el("button", "tws-spaces-insp-option") as HTMLButtonElement;
  button.type = "button";
  button.dataset.spaceInspectorCandidateItem = candidate.ref.itemId;
  if (autofocus) button.dataset.dialogAutofocus = "true";
  const optionIcon = el("span", "tws-spaces-insp-option-icon");
  optionIcon.setAttribute("aria-hidden", "true");
  optionIcon.innerHTML = icon("area", 16);
  const text = el("span", "tws-spaces-insp-option-text");
  text.append(
    el("span", "d-row-title tws-spaces-insp-option-label", candidate.label),
    el("span", "d-row-help tws-spaces-insp-option-context", candidateContext(candidate)),
  );
  const side = el("span", "tws-spaces-insp-option-side");
  const tone = candidate.subtract ? " is-local" : candidate.areaM2 === null ? " is-neutral" : "";
  const area = el(
    "span",
    `d-pill tws-spaces-insp-option-area${tone}`,
    areaText(candidate.areaM2, candidate.subtract),
  );
  const action = el("span", "tws-spaces-insp-option-action");
  action.setAttribute("aria-hidden", "true");
  action.innerHTML = icon("plus", 16);
  side.append(area, action);
  button.append(optionIcon, text, side);
  button.addEventListener("click", () => onChoose(candidate.ref));
  return button;
}

function bindChoiceNavigation(list: HTMLElement, choices: readonly HTMLButtonElement[]): void {
  list.addEventListener("keydown", (event) => {
    if (!choices.length) return;
    const key = event.key;
    if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const activeIndex = choices.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? choices.length - 1
          : key === "ArrowDown"
            ? activeIndex < 0
              ? 0
              : (activeIndex + 1) % choices.length
            : activeIndex < 0
              ? choices.length - 1
              : (activeIndex - 1 + choices.length) % choices.length;
    choices[next].focus({ preventScroll: true });
  });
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
  toggle.setAttribute("aria-haspopup", "dialog");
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

  let dialogClose: (() => void) | null = null;
  let dialogRoot: HTMLElement | null = null;
  let cleanup: () => void = () => undefined;
  const clearActive = (): void => {
    dialogClose = null;
    dialogRoot = null;
    toggle.setAttribute("aria-expanded", "false");
    toggle.removeAttribute("aria-controls");
    if (cleanups.get(container) === cleanup) cleanups.delete(container);
  };
  cleanup = (): void => {
    const close = dialogClose;
    if (close) close();
    else clearActive();
  };

  const choose = (ref: SelectionRef): void => {
    const hadFocusInside = Boolean(dialogRoot?.contains(document.activeElement));
    if (dialogClose) cleanup();
    onLink(model.spaceId, ref);
    if (!hadFocusInside) return;
    const next = container.querySelector<HTMLButtonElement>("[data-space-inspector-picker-toggle]");
    if (next && !next.disabled) next.focus({ preventScroll: true });
    else container.querySelector<HTMLElement>("[data-space-inspector-heading]")?.focus();
  };

  const openPicker = (): void => {
    if (dialogClose) {
      cleanup();
      return;
    }
    if (!toggle.isConnected) return;
    if (document.activeElement !== toggle) toggle.focus({ preventScroll: true });
    const seq = ++sequence;
    const listId = `tws-space-insp-list-${seq}`;
    const body = el("div", "tws-spaces-insp-picker-body");
    const list = el("div", "tws-spaces-insp-picker-list");
    list.id = listId;
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", t("takeoffWorkspace.spaces.inspector.pickerTitle"));
    body.append(list);
    if (!model.candidates.length) {
      list.append(
        el(
          "p",
          "d-empty-inline tws-spaces-insp-empty tws-spaces-insp-picker-empty",
          t("takeoffWorkspace.spaces.inspector.noCandidates"),
        ),
      );
    }
    const choices: HTMLButtonElement[] = [];
    for (const [index, candidate] of model.candidates.entries()) {
      const button = candidateRow(candidate, choose, index === 0);
      choices.push(button);
      list.append(button);
    }
    bindChoiceNavigation(list, choices);
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-controls", listId);
    cleanups.set(container, cleanup);
    void openDlg({
      title: t("takeoffWorkspace.spaces.inspector.pickerTitle"),
      subtitle: model.space.name,
      icon: "area",
      archetype: "standard",
      className: "tws-spaces-insp-picker-dialog",
      body,
      actions: [{ label: t("common.cancel"), value: "__cancel__", ghost: true }],
      onMount: (modal, close) => {
        dialogRoot = modal;
        dialogClose = close;
        choices[0]?.focus({ preventScroll: true });
      },
      onClose: clearActive,
    });
  };

  toggle.addEventListener("click", openPicker);
  wrap.append(toggle);
  container.append(wrap);
}
