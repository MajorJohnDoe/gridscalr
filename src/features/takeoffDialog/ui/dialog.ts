import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { openDialog } from "../../dialogHost";
import { unmountQuantities } from "../../quantities";
import { viewOnlyPanelNote } from "../../viewOnly";
import { TAKEOFF_LENSES, type TakeoffLens } from "../model";
import { mountLens, type LensHost } from "./lenses";

/**
 * The unified takeoff workspace ("Mängd"): one movable, non-modal dialog
 * (dialogHost lifecycle, ADR 0017) with five lenses over the same store and
 * editors as the settings hub, the Takeoff tab and the Order dialog.
 * Opening it, switching lenses and focusing a deep link write nothing; the
 * canvas behind it stays interactive and the overview numbers follow edits.
 */

export interface TakeoffDialogOptions {
  /** Initial lens; defaults to the overview. */
  lens?: TakeoffLens;
  /** Repaints the shell after a nested editor returns. */
  refresh?: () => void;
  /** Opens the space register for the Rooms/Area cards; host-owned. */
  openSpaces?: () => void;
  /** Shows the outside-takeoff Markups preset; the dialog closes first. */
  onShowTakeoffExcluded?: () => void;
}

const READ_ONLY_REASON_ID = "takeoff-dialog-readonly-reason";

function lensLabel(lens: TakeoffLens): string {
  return lens === "overview"
    ? t("takeoffDialog.lens.overview")
    : lens === "order"
      ? t("takeoffDialog.lens.order")
      : t(`takeoffSettings.tab.${lens}` as MessageKey);
}

export function openTakeoffDialog(options: TakeoffDialogOptions = {}): Promise<void> {
  if (!store.project) return Promise.resolve();

  let current: TakeoffLens = options.lens ?? "overview";
  let closeDialog: (() => void) | null = null;
  let unsubscribe: (() => void) | null = null;

  // The excluded-items action closes this window first, like the Order
  // dialog, so the Markups preset it opens is not buried behind it.
  const host: LensHost = {
    refresh: options.refresh ?? (() => undefined),
    openSpaces: options.openSpaces,
    onShowTakeoffExcluded: options.onShowTakeoffExcluded
      ? () => {
          const callback = options.onShowTakeoffExcluded!;
          closeDialog?.();
          callback();
        }
      : undefined,
  };

  const body = el("div", "takeoff-dialog");
  const nav = el("nav", "takeoff-dialog-nav");
  nav.setAttribute("aria-label", t("takeoffDialog.lensesAria"));
  const content = el("div", "takeoff-dialog-content");
  content.setAttribute("role", "region");
  content.setAttribute("aria-label", t("takeoffDialog.lensesAria"));

  if (store.readOnly) {
    const note = viewOnlyPanelNote();
    note.id = READ_ONLY_REASON_ID;
    body.append(note);
  }
  body.append(nav, content);

  const navButtons = new Map<TakeoffLens, HTMLButtonElement>();
  for (const lens of TAKEOFF_LENSES) {
    const button = el("button", "dialog-tab takeoff-dialog-tab", lensLabel(lens));
    button.type = "button";
    button.dataset.lens = lens;
    button.addEventListener("click", () => showLens(lens));
    nav.append(button);
    navButtons.set(lens, button);
  }

  const focusTarget = (selector?: string): void => {
    const target = selector ? content.querySelector<HTMLElement>(selector) : null;
    const heading =
      content.querySelector<HTMLElement>("[data-lens-heading]") ??
      content.querySelector<HTMLElement>("h3, h4");
    // A disabled editor (view-only) cannot take focus; land on the heading.
    if (target && !("disabled" in target && (target as HTMLInputElement).disabled)) {
      if (!target.hasAttribute("tabindex") && target.tagName !== "INPUT") target.tabIndex = -1;
      target.focus();
      return;
    }
    heading?.focus();
  };

  function showLens(lens: TakeoffLens, focusSelector?: string): void {
    current = lens;
    for (const [key, button] of navButtons) {
      const selected = key === lens;
      button.classList.toggle("is-active", selected);
      if (selected) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    mountLens(content, lens, host, switcher, READ_ONLY_REASON_ID);
    if (focusSelector) focusTarget(focusSelector);
  }

  const switcher = {
    show: (lens: TakeoffLens, focusSelector?: string) => showLens(lens, focusSelector),
  };

  return openDialog({
    title: t("takeoffDialog.title"),
    subtitle: t("takeoffDialog.subtitle"),
    body,
    extraWide: true,
    className: "takeoff-dialog-modal",
    // Plain raised footer button, as in the v8 prototype (#565); the
    // initial-focus fallback still lands on it.
    actions: [{ label: t("common.close"), value: "close" }],
    onMount: (_modal, close) => {
      closeDialog = close;
      showLens(current);
      // Live overview: the numbers are read-only views, so a change behind
      // the non-modal window (canvas, hub, undo) repaints them. The editing
      // lenses keep their own repaint idioms instead of being rebuilt under
      // the user's caret. A closed project closes the window.
      unsubscribe = store.subscribe((reason) => {
        if (!store.project) {
          close();
          return;
        }
        if (current !== "overview") return;
        if (reason === "change" || reason === "undo" || reason === "project") {
          showLens("overview");
        }
      });
    },
    onClose: () => {
      unsubscribe?.();
      unsubscribe = null;
      unmountQuantities();
    },
  }).then(() => undefined);
}
