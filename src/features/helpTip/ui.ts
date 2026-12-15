import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { t } from "../../i18n";

/**
 * DOM construction for one help tip: a small (?) trigger button beside its
 * label and the popup node it describes. Behaviour (when the popup opens,
 * where it is painted, how Escape reaches it) lives in `controller.ts`; this
 * module only builds the two nodes and their accessible names.
 */

export interface HelpTipParts {
  /** Inline wrapper the caller appends next to the labelled control. */
  root: HTMLElement;
  /** The (?) button. */
  trigger: HTMLButtonElement;
  /** The `role="tooltip"` popup; the controller portals it to <body>. */
  popup: HTMLElement;
}

let sequence = 0;

/**
 * Builds one help tip for `topic` (the visible label it explains, already
 * localized) showing the concise `text` explanation (already localized).
 * The trigger's accessible name is "Help: {topic}"; both strings come from
 * the caller through `t()`, so this module owns no copy of its own beyond
 * the shared trigger template.
 */
export function createHelpTipParts(topic: string, text: string): HelpTipParts {
  sequence += 1;
  const popupId = `help-tip-${sequence}`;

  const popup = el("div", "help-tip-popup", text);
  popup.id = popupId;
  popup.setAttribute("role", "tooltip");
  popup.hidden = true;

  const trigger = el("button", "help-tip-trigger");
  trigger.type = "button";
  trigger.innerHTML = icon("help", 16);
  trigger.setAttribute("aria-label", t("helpTip.triggerAria", { topic }));
  trigger.setAttribute("aria-expanded", "false");
  trigger.dataset.helpTipTopic = topic;

  const root = el("span", "help-tip");
  root.append(trigger);
  return { root, trigger, popup };
}
