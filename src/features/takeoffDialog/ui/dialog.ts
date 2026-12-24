import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { openDlg, type DlgNavigation, type DlgSection } from "../../dialogHost";
import { unmountQuantities } from "../../quantities";
import { viewOnlyPanelNote } from "../../viewOnly";
import { TAKEOFF_LENSES, type TakeoffLens } from "../model";
import { mountLens, type LensHost } from "./lenses";

/**
 * The unified takeoff workspace ("Mängd"): one movable, non-modal dialog
 * (dialogHost lifecycle, ADR 0017) with six lenses over the same store and
 * editors as the settings hub, the Takeoff tab and the Order dialog. Opening
 * it, switching lenses and focusing a deep link write nothing; the canvas
 * behind it stays interactive and the overview numbers follow edits.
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

const LENS_ICONS: Record<TakeoffLens, string> = {
  overview: "chart",
  objects: "shapes",
  fields: "text",
  tables: "schedule",
  cards: "cards",
  order: "clipboard",
};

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
  let navigation: DlgNavigation | undefined;
  let unsubscribe: (() => void) | null = null;
  let pendingFocusSelector: string | undefined;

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

  const panels = new Map<TakeoffLens, HTMLElement>();
  const sections: DlgSection[] = TAKEOFF_LENSES.map((lens) => {
    const panel = el("section", "takeoff-dialog-panel");
    panel.dataset.lensPanel = lens;
    panels.set(lens, panel);
    return { id: lens, label: lensLabel(lens), panel, icon: LENS_ICONS[lens] };
  });

  const panelFor = (lens: TakeoffLens): HTMLElement => panels.get(lens)!;

  const focusTarget = (panel: HTMLElement, selector?: string): void => {
    const target = selector ? panel.querySelector<HTMLElement>(selector) : null;
    const heading =
      panel.querySelector<HTMLElement>("[data-lens-heading]") ??
      panel.querySelector<HTMLElement>("h3, h4");
    // A disabled editor (view-only) cannot take focus; land on the heading.
    if (target && !("disabled" in target && (target as HTMLInputElement).disabled)) {
      if (!target.hasAttribute("tabindex") && target.tagName !== "INPUT") target.tabIndex = -1;
      target.focus();
      return;
    }
    heading?.focus();
  };

  function renderLens(lens: TakeoffLens, focusSelector?: string): void {
    current = lens;
    for (const panel of panels.values()) clear(panel);
    const panel = panelFor(lens);
    const body = el("div", "takeoff-dialog-lens");
    panel.append(body);
    if (store.readOnly) {
      const note = viewOnlyPanelNote();
      note.id = READ_ONLY_REASON_ID;
      panel.insertBefore(note, body);
    }
    mountLens(body, lens, host, switcher, READ_ONLY_REASON_ID, focusSelector);
    if (focusSelector) focusTarget(panel, focusSelector);
  }

  const switcher = {
    show: (lens: TakeoffLens, focusSelector?: string) => {
      if (navigation) {
        pendingFocusSelector = focusSelector;
        navigation.select(lens);
        pendingFocusSelector = undefined;
        focusTarget(panelFor(lens), focusSelector);
      } else {
        renderLens(lens, focusSelector);
      }
    },
  };

  return openDlg({
    title: t("takeoffDialog.title"),
    subtitle: t("takeoffDialog.subtitle"),
    icon: "chart",
    archetype: "takeoff",
    height: "workspace",
    className: "takeoff-dialog-window",
    sections,
    navMode: "tabs",
    navLabel: t("takeoffDialog.lensesAria"),
    activeSection: current,
    onSectionSelect: (id) => {
      const selector = pendingFocusSelector;
      pendingFocusSelector = undefined;
      renderLens(id as TakeoffLens, selector);
    },
    // Plain raised footer button, as in the V5 reference; the initial-focus
    // fallback still lands on it.
    actions: [{ label: t("common.close"), value: "close" }],
    onMount: (_modal, close, nav) => {
      closeDialog = close;
      navigation = nav;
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
          renderLens("overview");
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
