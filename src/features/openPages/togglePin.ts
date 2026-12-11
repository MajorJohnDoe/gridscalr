import { openPageTab, previewPageTab, type OpenPagesState } from "./model";
import type { PageId } from "../../model/types";

/**
 * Toggles one page's pin state without activating it, for the page card's
 * visible pin button. Pinning a page with no tab appends a pinned tab and
 * leaves the preview and active page untouched; pinning the preview pins it in
 * place. Unpinning demotes the tab to the single preview when there is room,
 * or drops the tab when another preview already exists (the preview is the
 * disposable tab). The active page never changes to a background page.
 */
export function togglePageTabPin(state: OpenPagesState, pageId: PageId): OpenPagesState {
  const tab = openPageTab(state, pageId);
  if (!tab) {
    return { tabs: [...state.tabs, { pageId, pinned: true }], activePageId: state.activePageId };
  }
  if (!tab.pinned) {
    return {
      tabs: state.tabs.map((entry) =>
        entry.pageId === pageId ? { ...entry, pinned: true } : entry,
      ),
      activePageId: state.activePageId,
    };
  }
  if (state.activePageId === pageId) {
    return {
      tabs: state.tabs
        .filter((entry) => entry.pageId === pageId || entry.pinned)
        .map((entry) => (entry.pageId === pageId ? { ...entry, pinned: false } : entry)),
      activePageId: state.activePageId,
    };
  }
  if (previewPageTab(state)) {
    return {
      tabs: state.tabs.filter((entry) => entry.pageId !== pageId),
      activePageId: state.activePageId,
    };
  }
  return {
    tabs: state.tabs.map((entry) =>
      entry.pageId === pageId ? { ...entry, pinned: false } : entry,
    ),
    activePageId: state.activePageId,
  };
}
