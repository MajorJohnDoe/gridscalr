import { isEditableTarget, isModalSurfaceOpen } from "../../ui/dom";
import { dialogCount } from "../dialogHost";
import { transientOverlayCount } from "../transientOverlay";

/**
 * Keyboard ownership for the drawing-side flow. Menus/flyouts, dialogs and
 * editable fields keep their own keys; otherwise the flow allows only the
 * documented navigation/undo/zoom/save set and blocks app shortcuts such as
 * Ctrl+N/X/D or Ctrl+Alt+W, including while focus sits inside the panel.
 */

export interface SpaceLinkFlowKeyboardHost {
  isInsidePanel: (target: EventTarget | null) => boolean;
  cancel: () => void;
}

function editableTarget(target: EventTarget | null): boolean {
  if (isEditableTarget(target)) return true;
  return (
    target instanceof Element &&
    Boolean(
      target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"),
    )
  );
}

export function installSpaceLinkFlowKeyboard(host: SpaceLinkFlowKeyboardHost): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    if (event.isComposing || event.keyCode === 229) return;
    if (editableTarget(event.target)) return;
    if (isModalSurfaceOpen()) return;
    if (transientOverlayCount() > 0) return;
    const mod = event.ctrlKey || event.metaKey;
    if (event.key === "Escape" && !mod && !event.altKey) {
      if (dialogCount() > 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      host.cancel();
      return;
    }
    if (mod) {
      const key = event.key.toLowerCase();
      const allowed =
        !event.altKey &&
        (key === "z" ||
          key === "y" ||
          key === "=" ||
          key === "+" ||
          key === "-" ||
          key === "0" ||
          key === "1" ||
          (key === "s" && !event.shiftKey));
      if (allowed) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.altKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (host.isInsidePanel(event.target)) return;
    if (event.key === "PageUp" || event.key === "PageDown") return;
    if (event.code === "Space") return;
    if (event.key === "Tab") return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener("keydown", onKeyDown, true);
  return () => window.removeEventListener("keydown", onKeyDown, true);
}
