import { t } from "../../i18n";
import type { PageId } from "../../model/types";
import type { PopoverItem } from "../../ui/popover";
import { openPageTab, pageTabCanMove, type OpenPageTabInfo, type OpenPagesState } from "./model";

/**
 * Menu models for the open-page tabs.
 *
 * Every list is rebuilt from the current state on open: the tab menu disables
 * the action that would change nothing, and the page card contribution disables
 * only a page that is already pinned.
 */

export interface TabMenuHandlers {
  pin: () => void;
  moveLeft: () => void;
  moveRight: () => void;
  close: () => void;
  closeOthers: () => void;
}

export interface PageCardTabHandlers {
  pin: () => void;
}

/**
 * The tab context menu. Pin applies only to the preview tab. Move left and
 * Move right are the keyboard route for a reorder, so drag is never the only
 * way. Close and Close others need more than one tab.
 */
export function tabMenuItems(
  state: OpenPagesState,
  pageId: PageId,
  handlers: TabMenuHandlers,
): PopoverItem[] {
  const tab = openPageTab(state, pageId);
  if (!tab) return [];
  const multiple = state.tabs.length > 1;
  return [
    {
      label: t("openPages.menuPin"),
      icon: "pin",
      disabled: tab.pinned,
      action: handlers.pin,
    },
    { separator: true },
    {
      label: t("openPages.menuMoveLeft"),
      icon: "chevronLeft",
      disabled: !pageTabCanMove(state, pageId, -1),
      action: handlers.moveLeft,
    },
    {
      label: t("openPages.menuMoveRight"),
      icon: "chevronRight",
      disabled: !pageTabCanMove(state, pageId, 1),
      action: handlers.moveRight,
    },
    { separator: true },
    {
      label: t("openPages.menuClose"),
      icon: "close",
      disabled: !multiple,
      action: handlers.close,
    },
    {
      label: t("openPages.menuCloseOthers"),
      icon: "close",
      disabled: !multiple,
      action: handlers.closeOthers,
    },
  ];
}

/**
 * The one entry the page card menu contributes. Pin as tab is a no-op on a page
 * that is already pinned; a page that is not open becomes a pinned tab.
 */
export function pageCardTabMenuItems(
  info: OpenPageTabInfo,
  handlers: PageCardTabHandlers,
): PopoverItem[] {
  return [
    {
      label: t("openPages.pageMenuPin"),
      icon: "pin",
      disabled: info.pinned,
      action: handlers.pin,
    },
  ];
}
