import { registerTransientOverlay, type TransientOverlayHandle } from "../../transientOverlay";
import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
/**
 * Help popover of the takeoff workspace header. It explains the four views
 * and the row-basis inspector, and deep-links to Definitioner · Objekt in the
 * same window. The popover is a transient surface: Escape, outside pointer
 * down and choosing the link all close it and release focus.
 */
export interface HelpPopoverController {
  button: HTMLButtonElement;
  popover: HTMLElement;
  close: () => void;
  dispose: () => void;
}
export function createHelpPopover(onOpenDefinitions: () => void): HelpPopoverController {
  const button = el("button", "d-iconbtn tws-icon-btn tws-help-btn") as HTMLButtonElement;
  button.type = "button";
  button.innerHTML = icon("help", 16);
  button.title = t("takeoffWorkspace.help.label");
  button.setAttribute("aria-label", t("takeoffWorkspace.help.label"));
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "tws-help-popover");

  const popover = el("div", "tws-help-popover");
  popover.id = "tws-help-popover";
  popover.hidden = true;
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-label", t("takeoffWorkspace.help.aria"));

  popover.append(el("div", "tws-help-title", t("takeoffWorkspace.help.title")));
  const items: Array<{ icon: string; title: string; text: string }> = [
    {
      icon: "schedule",
      title: t("takeoffWorkspace.tab.schedules"),
      text: t("takeoffWorkspace.help.schedules"),
    },
    {
      icon: "clipboard",
      title: t("takeoffWorkspace.tab.order"),
      text: t("takeoffWorkspace.help.order"),
    },
    {
      icon: "shapes",
      title: t("takeoffWorkspace.tab.spaces"),
      text: t("takeoffWorkspace.help.spaces"),
    },
    {
      icon: "settings",
      title: t("takeoffWorkspace.tab.definitions"),
      text: t("takeoffWorkspace.help.definitions"),
    },
    {
      icon: "search",
      title: t("takeoffWorkspace.help.rowTrace"),
      text: t("takeoffWorkspace.help.rowTraceText"),
    },
  ];
  for (const item of items) {
    const row = el("div", "tws-help-item");
    const mark = el("span", "tws-help-item-icon");
    mark.innerHTML = icon(item.icon, 14);
    const copy = el("div");
    copy.append(el("strong", "", item.title), el("span", "", item.text));
    row.append(mark, copy);
    popover.append(row);
  }
  const foot = el("div", "tws-help-foot");
  foot.append(el("span", "tws-help-muted", t("takeoffWorkspace.help.footer")));
  const link = el("button", "d-link small tws-help-link", t("takeoffWorkspace.openDefinitions"));
  link.type = "button";
  foot.append(link);
  popover.append(foot);

  let handle: TransientOverlayHandle | null = null;
  let listening = false;

  const hide = (): void => {
    if (popover.hidden) return;
    popover.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (listening) {
      document.removeEventListener("pointerdown", onOutside, true);
      listening = false;
    }
    handle?.unregister();
    handle = null;
  };

  const close = (): void => {
    if (popover.hidden) return;
    hide();
    if (button.isConnected) button.focus({ preventScroll: true });
  };

  const onOutside = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (popover.contains(target) || button.contains(target)) return;
    close();
  };

  const open = (): void => {
    if (!popover.hidden) return;
    popover.hidden = false;
    button.setAttribute("aria-expanded", "true");
    handle = registerTransientOverlay(popover, () => {
      hide();
      button.focus({ preventScroll: true });
    });
    document.addEventListener("pointerdown", onOutside, true);
    listening = true;
    link.focus({ preventScroll: true });
  };

  button.addEventListener("click", () => {
    if (popover.hidden) open();
    else hide();
  });

  link.addEventListener("click", () => {
    hide();
    onOpenDefinitions();
  });

  return {
    button,
    popover,
    close,
    dispose: () => {
      hide();
      button.remove();
      popover.remove();
    },
  };
}
