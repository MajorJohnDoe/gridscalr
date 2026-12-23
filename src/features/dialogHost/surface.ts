import { el } from "../../ui/dom";
import { mountDialog } from "./controller";
import type { DialogAction } from "./model";
import { buildDialogShell } from "./shell";
import { defaultDlgNavMode, type DlgArchetype, type DlgHeight, type DlgNavMode } from "./v5Model";
import { createDlgNavigation, type DlgNavigation, type DlgSection } from "./v5Navigation";

/**
 * Shared dialog window orchestration: build the legacy `.modal` or additive V5
 * `.dlg` surface, run validation/actions and mount it through the ADR 0017
 * controller. Existing dialogs stay on the legacy shell until L2–L4 migrate.
 */

export interface DialogOptions {
  title: string;
  subtitle?: string;
  /** Single content body; optional for `DlgOptions` when `sections` are used. */
  body: HTMLElement;
  actions: DialogAction[];
  /** Returns a message to show and keep the dialog open instead of finishing. */
  onValidate?: (value: string) => string | null | Promise<string | null>;
  /** Called after the dialog is mounted, for dynamic button and field state. */
  onMount?: (modal: HTMLElement, close: () => void, navigation?: DlgNavigation) => void;
  onClose?: () => void;
  wide?: boolean;
  extraWide?: boolean;
  workspace?: boolean;
  icon?: string;
  /** Optional semantic tone on the compact V5 header icon tile. */
  iconTone?: "warn" | "danger";
  tabs?: HTMLElement;
  className?: string;
  headerActions?: readonly HTMLElement[];
  onAction?: (value: string) => boolean | void | Promise<boolean | void>;
  /** Opt into the V5 `.dlg` shell; defaults to the legacy `.modal` shell. */
  design?: "modal" | "dlg";
  /** V5 shell archetype; defaults to the standard 720 px window. */
  archetype?: DlgArchetype;
  /** V5 fixed height archetype (workspace 700, settings 640, help 600). */
  height?: DlgHeight;
  /** V5 navigation sections; replaces `body` with a tablist/tabpanel layout. */
  sections?: readonly DlgSection[];
  /** V5 navigation mode; defaults to tabs for 2–4 sections and rail for 5+. */
  navMode?: DlgNavMode;
  /** Accessible label for the V5 tablist/rail. */
  navLabel?: string;
  /** Optional uppercase group label above a side category rail. */
  sideLabel?: string;
  /** Initially active V5 section id; defaults to the first section. */
  activeSection?: string;
  /** Called whenever the active V5 section changes, including initial render. */
  onSectionSelect?: (id: string) => void;
}

export type DlgOptions = Omit<DialogOptions, "body" | "design"> & { body?: HTMLElement };

type WindowOptions = Omit<DialogOptions, "body"> & { body?: HTMLElement };

let titleSequence = 0;

function isUnavailableForInitialFocus(element: HTMLElement): boolean {
  if (element.hasAttribute("disabled")) return true;
  if (element.hidden || element.closest("[hidden]") || element.closest("[inert]")) return true;
  return element instanceof HTMLInputElement && element.type === "hidden";
}

function initialFocusFor(
  variant: "modal" | "dlg",
  modal: HTMLElement,
  footer: HTMLElement,
): HTMLElement | null {
  const marked = [...modal.querySelectorAll<HTMLElement>("[data-dialog-autofocus]")].find(
    (element) => !isUnavailableForInitialFocus(element),
  );
  if (marked) return marked;
  const input = [...modal.querySelectorAll<HTMLElement>("input, textarea, select")].find(
    (element) => !isUnavailableForInitialFocus(element),
  );
  const primarySelector =
    variant === "dlg"
      ? "button.d-btn.is-primary:not([disabled])"
      : "button.btn-primary:not([disabled])";
  const buttonSelector =
    variant === "dlg" ? "button.d-btn:not([disabled])" : "button.btn:not([disabled])";
  const dangerClasses = variant === "dlg" ? ["is-danger", "is-solid-danger"] : ["btn-danger"];
  const isDanger = (button: HTMLButtonElement) =>
    dangerClasses.some((name) => button.classList.contains(name));
  const primary = [...footer.querySelectorAll<HTMLButtonElement>(primarySelector)].find(
    (button) => !isUnavailableForInitialFocus(button),
  );
  const safe = [...footer.querySelectorAll<HTMLButtonElement>(buttonSelector)].find(
    (button) => !isUnavailableForInitialFocus(button) && !isDanger(button),
  );
  // Destructive primary actions must not receive focus by default.
  return input ?? (primary && !isDanger(primary) ? primary : safe) ?? primary ?? null;
}

function actionClass(action: DialogAction, variant: "modal" | "dlg"): string {
  if (variant === "modal") {
    return `btn${action.primary ? " btn-primary" : ""}${action.danger ? " btn-danger" : ""}${
      action.ghost ? " btn-ghost" : ""
    }`;
  }
  const classes = ["d-btn"];
  if (action.danger) classes.push(action.primary ? "is-solid-danger" : "is-danger");
  else if (action.primary) classes.push("is-primary");
  if (action.ghost && !action.danger && !action.primary) classes.push("is-ghost");
  return classes.join(" ");
}

function openWindow(options: WindowOptions, variant: "modal" | "dlg"): Promise<string | null> {
  return new Promise((resolve) => {
    let result: string | null = null;
    titleSequence += 1;
    const titleId = `dialog-title-${titleSequence}`;
    const layer = el("div", "dialog-layer");
    const shell = buildDialogShell({
      variant,
      titleId,
      title: options.title,
      subtitle: options.subtitle,
      icon: options.icon,
      iconTone: options.iconTone,
      headerActions: options.headerActions,
      className: options.className,
      wide: options.wide,
      extraWide: options.extraWide,
      workspace: options.workspace,
      archetype: options.archetype,
      height: options.height,
    });
    const { root: modal, header, body, footer, close } = shell;
    let navigation: DlgNavigation | undefined;
    if (variant === "dlg" && options.sections?.length) {
      const mode = options.navMode ?? defaultDlgNavMode(options.sections.length);
      navigation = createDlgNavigation({
        mode,
        label: options.navLabel ?? options.title,
        sideLabel: options.sideLabel,
        sections: options.sections,
        initialId: options.activeSection,
        onSelect: options.onSectionSelect,
      });
      if (mode !== "tabs") body.classList.add("flush");
      body.append(navigation.content);
    } else if (options.body) {
      body.append(options.body);
    }

    let busy = false;
    let error: HTMLElement | null = null;
    const showError = (message: string): void => {
      if (!error) {
        error = el("p", variant === "dlg" ? "d-error" : "form-error");
        error.setAttribute("role", "alert");
        body.append(error);
      }
      error.textContent = message;
    };

    const mounted = mountDialog(
      { layer, modal, dragHandle: header },
      () => {
        options.onClose?.();
        resolve(result);
      },
      {
        initialFocus: () => initialFocusFor(variant, modal, footer),
      },
    );

    const finish = (value: string | null): void => {
      result = value;
      mounted.close();
    };

    const runAction = async (action: DialogAction): Promise<void> => {
      if (action.value === "__cancel__") {
        finish(null);
        return;
      }
      if (busy) return;
      busy = true;
      try {
        if (options.onAction) {
          const keepOpen = await options.onAction(action.value);
          if (keepOpen === false) return;
        }
        const validation = await options.onValidate?.(action.value);
        if (validation) {
          showError(validation);
          return;
        }
        finish(action.value);
      } finally {
        busy = false;
      }
    };

    for (const action of options.actions) {
      const btn = el("button", actionClass(action, variant), action.label);
      btn.type = "button";
      btn.dataset.action = action.value;
      btn.addEventListener("click", () => void runAction(action));
      footer.append(btn);
    }

    modal.append(header);
    if (variant === "dlg") {
      const topTabs = navigation?.tabs ?? options.tabs;
      if (topTabs) modal.append(topTabs);
    } else if (options.workspace && options.tabs) {
      modal.append(options.tabs);
    }
    modal.append(body, footer);
    layer.append(modal);
    close.addEventListener("click", () => finish(null));
    options.onMount?.(modal, () => finish(null), navigation);
  });
}

export function openDialog(options: DialogOptions): Promise<string | null> {
  return openWindow(options, options.design === "dlg" ? "dlg" : "modal");
}

/** Opens the shared V5 `.dlg` surface through the same ADR 0017 controller. */
export function openDlg(options: DlgOptions): Promise<string | null> {
  return openWindow({ ...options, design: "dlg" }, "dlg");
}
