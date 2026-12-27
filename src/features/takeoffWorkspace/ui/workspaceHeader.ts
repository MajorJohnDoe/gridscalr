import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { TakeoffWorkspaceTargetInput } from "../model/navigation";
import { createHelpPopover } from "./help";

/**
 * Header of the full-window takeoff workspace: back to drawing, title/subtitle,
 * view actions, the narrow-layout panel toggles, Help popover and Definitions
 * gear. The responsive drawer state owns the toggles element behaviour.
 */
export interface WorkspaceHeaderCallbacks {
  onBack: () => void;
  onNavigate: (target: TakeoffWorkspaceTargetInput) => void;
}

export interface WorkspaceHeaderParts {
  head: HTMLElement;
  subtitle: HTMLElement;
  help: ReturnType<typeof createHelpPopover>;
  gear: HTMLButtonElement;
  headActions: HTMLElement;
}

export function buildWorkspaceHeader(
  callbacks: WorkspaceHeaderCallbacks,
  layoutToggles: HTMLElement,
): WorkspaceHeaderParts {
  const head = el("header", "tws-head");
  const back = el("button", "d-btn is-ghost is-small tws-back") as HTMLButtonElement;
  back.type = "button";
  back.title = t("takeoffWorkspace.backTitle");
  back.innerHTML = icon("chevronLeft", 14);
  back.append(el("span", "", t("takeoffWorkspace.back")));
  back.addEventListener("click", () => callbacks.onBack());

  const titleBlock = el("div", "tws-title-block");
  const titleTile = el("span", "tws-title-tile");
  titleTile.innerHTML = icon("schedule", 16);
  const titleText = el("div", "tws-title-text");
  const title = el("h1", "", t("takeoffWorkspace.title"));
  title.id = "tws-title";
  const subtitle = el("p", "tws-subtitle");
  titleText.append(title, subtitle);
  titleBlock.append(titleTile, titleText);

  const headActions = el("div", "tws-head-actions");
  headActions.dataset.twsHeadActions = "";
  const help = createHelpPopover(() =>
    callbacks.onNavigate({ view: "definitions", section: "objects" }),
  );
  const gear = el("button", "d-iconbtn tws-icon-btn tws-gear") as HTMLButtonElement;
  gear.type = "button";
  gear.innerHTML = icon("settings", 16);
  gear.title = t("takeoffWorkspace.openDefinitions");
  gear.setAttribute("aria-label", t("takeoffWorkspace.openDefinitions"));
  gear.setAttribute("aria-pressed", "false");
  gear.addEventListener("click", () =>
    callbacks.onNavigate({ view: "definitions", section: "objects" }),
  );
  head.append(back, titleBlock, headActions, layoutToggles, help.button, gear, help.popover);
  return { head, subtitle, help, gear, headActions };
}
