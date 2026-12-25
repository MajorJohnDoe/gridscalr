import { t } from "../../../i18n";
import type { PageId } from "../../../model/types";
import { store } from "../../../state/store";
import { openDlg } from "../../dialogHost";
import { createSpacesRegister } from "./register";

/** Legacy spaces window: shared register host with V5 shell and close-after-reveal. */

export interface SpacesDialogOptions {
  /** Reveals one measurement on the drawing after the dialog has closed. */
  revealItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  /** Deep link: lands on this space, clearing any search that would hide it. */
  revealSpaceId?: string;
}

export function openSpacesDialog(options: SpacesDialogOptions = {}): Promise<void> {
  if (!store.project) return Promise.resolve();
  let close: (() => void) | null = null;
  const register = createSpacesRegister({
    revealSpaceId: options.revealSpaceId,
    onReveal: (measurement) => {
      options.revealItem?.(measurement.pageId, measurement.layerId, measurement.itemId);
      close?.();
    },
    onProjectClosed: () => close?.(),
  });
  register.root.classList.add("spaces-dialog");

  return openDlg({
    title: t("spaces.dialogTitle"),
    subtitle: t("spaces.dialogSubtitle"),
    icon: "shapes",
    archetype: "standard",
    className: "spaces-window",
    body: register.root,
    actions: [{ label: t("common.close"), value: "close" }],
    onMount: (_modal, closeModal) => {
      close = closeModal;
      requestAnimationFrame(() => register.applyReveal());
    },
    onClose: () => register.dispose(),
  }).then(() => undefined);
}
