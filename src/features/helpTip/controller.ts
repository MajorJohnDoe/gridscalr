import { registerTransientOverlay, type TransientOverlayHandle } from "../transientOverlay";
import { placeHelpTip } from "./model";
import { createHelpTipParts, type HelpTipParts } from "./ui";

/**
 * Behaviour of every help tip, in one place: exactly one popup is open at a
 * time, painted through a portal on <body> at the transient-overlay level so
 * a dialog's scroll region can never clip it, opened by hover, keyboard focus
 * or click/tap (which pins it until it is toggled, dismissed or blurred),
 * and dismissed by Escape through the shared transient registry — the same
 * route menus and flyouts use, so it always closes before the dialog under
 * it. The trigger is a plain button: no focus trap, a visible focus ring
 * from the shared `:focus-visible` rule, and a ≥24 px hit target in CSS.
 */

interface OpenTip {
  parts: HelpTipParts;
  pinned: boolean;
  registration: TransientOverlayHandle | null;
  observer: MutationObserver | null;
  armTimer: number;
}

let openTip: OpenTip | null = null;

/**
 * The tip whose trigger is being refocused by `closeHelpTip(true)`. Its
 * `focus` listener checks this guard so the synthetic focus event can never
 * reopen the popup that was just closed (the focus event fires synchronously
 * inside `trigger.focus()`).
 */
let refocusing: HelpTipParts | null = null;

function positionTip(): void {
  if (!openTip) return;
  const { trigger, popup } = openTip.parts;
  if (!trigger.isConnected) {
    closeHelpTip();
    return;
  }
  const rect = trigger.getBoundingClientRect();
  const position = placeHelpTip(
    {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    },
    { width: popup.offsetWidth, height: popup.offsetHeight },
    { width: window.innerWidth, height: window.innerHeight },
  );
  popup.dataset.helpTipPlacement = position.placement;
  popup.style.left = `${Math.round(position.left)}px`;
  popup.style.top = `${Math.round(position.top)}px`;
}

function onViewportChange(): void {
  positionTip();
}

function onOutsidePointerDown(event: PointerEvent): void {
  if (!openTip) return;
  const target = event.target;
  if (
    target instanceof Node &&
    (openTip.parts.trigger.contains(target) || openTip.parts.popup.contains(target))
  ) {
    return;
  }
  closeHelpTip();
}

function openHelpTip(parts: HelpTipParts, pinned: boolean): void {
  if (openTip?.parts === parts) {
    if (pinned) openTip.pinned = true;
    return;
  }
  closeHelpTip();
  const tip: OpenTip = { parts, pinned, registration: null, observer: null, armTimer: 0 };
  openTip = tip;
  const { trigger, popup } = parts;
  document.body.append(popup);
  popup.hidden = false;
  trigger.setAttribute("aria-expanded", "true");
  trigger.setAttribute("aria-describedby", popup.id);
  positionTip();
  // Escape route: the shared registry closes this popup before any dialog.
  // Focus returns to the trigger only when the trigger already had it (the
  // keyboard flow); a hover-opened tip must close without stealing focus
  // from wherever it currently is, and must never reopen on the first press.
  tip.registration = registerTransientOverlay(popup, () => {
    closeHelpTip(document.activeElement === trigger);
  });
  window.addEventListener("resize", onViewportChange);
  document.addEventListener("scroll", onViewportChange, true);
  // A lens rebuild replaces the trigger under an open popup; watch for the
  // trigger leaving the document and close instead of leaving an orphan.
  if (typeof MutationObserver !== "undefined") {
    tip.observer = new MutationObserver(() => {
      if (openTip === tip && !trigger.isConnected) closeHelpTip();
    });
    tip.observer.observe(document.body, { childList: true, subtree: true });
  }
  // Arm the outside dismissal next turn, so the click/tap that opened the
  // popup does not close it again in the same gesture.
  tip.armTimer = window.setTimeout(() => {
    if (openTip === tip) document.addEventListener("pointerdown", onOutsidePointerDown, true);
  }, 0);
}

/** Closes the open help tip, if any; optionally returns focus to its trigger. */
export function closeHelpTip(returnFocus = false): void {
  const tip = openTip;
  if (!tip) return;
  openTip = null;
  if (tip.armTimer) window.clearTimeout(tip.armTimer);
  document.removeEventListener("pointerdown", onOutsidePointerDown, true);
  window.removeEventListener("resize", onViewportChange);
  document.removeEventListener("scroll", onViewportChange, true);
  tip.observer?.disconnect();
  tip.registration?.unregister();
  const { trigger, popup } = tip.parts;
  popup.hidden = true;
  popup.remove();
  trigger.setAttribute("aria-expanded", "false");
  trigger.removeAttribute("aria-describedby");
  if (returnFocus && trigger.isConnected) {
    refocusing = tip.parts;
    try {
      trigger.focus({ preventScroll: true });
    } finally {
      refocusing = null;
    }
  }
}

/** Whether a help-tip popup is currently open (tests and hosts). */
export function isHelpTipOpen(): boolean {
  return openTip !== null;
}

function attach(parts: HelpTipParts): void {
  const { trigger } = parts;
  const closeIfUnpinned = (): void => {
    if (openTip?.parts === parts && !openTip.pinned) closeHelpTip();
  };
  trigger.addEventListener("mouseenter", () => openHelpTip(parts, false));
  trigger.addEventListener("mouseleave", closeIfUnpinned);
  trigger.addEventListener("focus", () => {
    if (refocusing === parts) return;
    openHelpTip(parts, false);
  });
  trigger.addEventListener("blur", closeIfUnpinned);
  trigger.addEventListener("click", (event) => {
    // A tip next to a label must never forward the activation to the labelled
    // control (a checkbox toggle, a select), nor submit an enclosing form.
    event.preventDefault();
    event.stopPropagation();
    if (openTip?.parts === parts && openTip.pinned) {
      closeHelpTip();
      return;
    }
    openHelpTip(parts, true);
  });
}

/**
 * Creates a (?) help tip for `topic` with the concise explanation `text`
 * (both already localized by the caller through `t()`). Append the returned
 * inline wrapper beside the label it explains; hover, keyboard focus and
 * click/tap all open it, Escape dismisses it.
 */
export function helpTip(topic: string, text: string): HTMLElement {
  const parts = createHelpTipParts(topic, text);
  attach(parts);
  return parts.root;
}
