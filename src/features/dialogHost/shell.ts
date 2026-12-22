import { t } from "../../i18n";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { dlgShellClass, type DlgArchetype, type DlgHeight } from "./v5Model";

/**
 * Shared dialog shell construction: legacy `.modal` markup and the additive V5
 * `.dlg` markup. Behaviour (stacking, drag, focus, Escape) stays in
 * `controller.ts`; this module only builds the DOM surface.
 */

export interface DialogShellInput {
  variant: "modal" | "dlg";
  titleId: string;
  title: string;
  subtitle?: string;
  icon?: string;
  /** Optional semantic tone on the compact V5 header icon tile. */
  iconTone?: "warn" | "danger";
  headerActions?: readonly HTMLElement[];
  className?: string;
  wide?: boolean;
  extraWide?: boolean;
  workspace?: boolean;
  archetype?: DlgArchetype;
  height?: DlgHeight;
}

export interface DialogShellParts {
  root: HTMLElement;
  header: HTMLElement;
  body: HTMLElement;
  footer: HTMLElement;
  close: HTMLButtonElement;
}

function buildClose(variant: "modal" | "dlg"): HTMLButtonElement {
  const close = el("button", variant === "dlg" ? "dlg-close" : "icon-btn modal-close");
  close.type = "button";
  close.title = t("common.close");
  close.setAttribute("aria-label", t("common.close"));
  close.innerHTML = icon("close", 16);
  return close;
}

function buildLegacyShell(input: DialogShellInput, close: HTMLButtonElement): DialogShellParts {
  const { wide, extraWide, workspace, className } = input;
  const root = el(
    "div",
    `modal${wide ? " modal-wide" : ""}${extraWide ? " modal-extra-wide" : ""}${
      workspace ? " modal-workspace" : ""
    }${className ? ` ${className}` : ""}`,
  );
  const header = el("div", "modal-header");
  if (workspace && input.icon) {
    const tile = el("div", "modal-title-icon");
    tile.setAttribute("aria-hidden", "true");
    tile.innerHTML = icon(input.icon, 22);
    header.append(tile);
  }
  const titles = el("div", "modal-titles");
  const title = el("h2", "", input.title);
  title.id = input.titleId;
  titles.append(title);
  if (input.subtitle) titles.append(el("p", "modal-subtitle", input.subtitle));
  header.append(titles);
  if (input.headerActions?.length) {
    const actions = el("div", "modal-header-actions");
    for (const node of input.headerActions) actions.append(node);
    header.append(actions);
  }
  header.append(close);
  return {
    root,
    header,
    body: el("div", "modal-body"),
    footer: el("div", "modal-footer"),
    close,
  };
}

function buildDlgShell(input: DialogShellInput, close: HTMLButtonElement): DialogShellParts {
  const className = [dlgShellClass(input.archetype, input.height), input.className ?? ""]
    .filter(Boolean)
    .join(" ");
  const root = el("div", className);
  const header = el("div", "dlg-head");
  if (input.icon) {
    const tile = el("div", `dlg-icon${input.iconTone ? ` is-${input.iconTone}` : ""}`);
    tile.setAttribute("aria-hidden", "true");
    tile.innerHTML = icon(input.icon, 18);
    header.append(tile);
  }
  const titles = el("div", "dlg-titles");
  const title = el("h2", "", input.title);
  title.id = input.titleId;
  titles.append(title);
  if (input.subtitle) titles.append(el("p", "dlg-sub", input.subtitle));
  header.append(titles);
  if (input.headerActions?.length) {
    const actions = el("div", "dlg-head-actions");
    for (const node of input.headerActions) actions.append(node);
    header.append(actions);
  }
  header.append(close);
  return {
    root,
    header,
    body: el("div", "dlg-body"),
    footer: el("div", "dlg-foot"),
    close,
  };
}

export function buildDialogShell(input: DialogShellInput): DialogShellParts {
  const close = buildClose(input.variant);
  const parts =
    input.variant === "dlg" ? buildDlgShell(input, close) : buildLegacyShell(input, close);
  parts.root.setAttribute("role", "dialog");
  // Non-modal by product decision (ADR 0017): the drawing stays interactive.
  parts.root.setAttribute("aria-modal", "false");
  parts.root.tabIndex = -1;
  parts.root.setAttribute("aria-labelledby", input.titleId);
  return parts;
}
