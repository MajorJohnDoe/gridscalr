import { describe, expect, it } from "vitest";
import {
  activatePage,
  closePageTab,
  cyclePageTab,
  emptyOpenPages,
  hasSinglePreview,
  horizontalWheelScroll,
  movePageTab,
  openPageTab,
  PAGE_CARD_PIN_MS,
  PageCardPinGesture,
  pageTabCanMove,
  pinDropPage,
  pinPageTab,
  previewPageTab,
  prunePageTabs,
  reorderPageTab,
  seedOpenPages,
  tabCycleDirection,
  togglePageTabPin,
  type OpenPagesState,
} from "../src/features/openPages";

const A = "page_a";
const B = "page_b";
const C = "page_c";
const D = "page_d";

function state(
  tabs: ReadonlyArray<[string, boolean]>,
  activePageId: string | null,
): OpenPagesState {
  return { tabs: tabs.map(([pageId, pinned]) => ({ pageId, pinned })), activePageId };
}

function ids(value: OpenPagesState): string[] {
  return value.tabs.map((tab) => tab.pageId);
}

describe("open-pages model", () => {
  it("seeds one preview tab for the page a project opens on", () => {
    const seeded = seedOpenPages(A);
    expect(seeded).toEqual({ tabs: [{ pageId: A, pinned: false }], activePageId: A });
    expect(previewPageTab(seeded)?.pageId).toBe(A);
    expect(hasSinglePreview(seeded)).toBe(true);
  });

  it("has no tabs for a zero-page project or a closed project", () => {
    expect(seedOpenPages(null)).toEqual(emptyOpenPages());
    expect(emptyOpenPages()).toEqual({ tabs: [], activePageId: null });
    expect(previewPageTab(emptyOpenPages())).toBeUndefined();
  });

  it("replaces the single preview when a new page is activated", () => {
    const next = activatePage(seedOpenPages(A), B);
    expect(ids(next)).toEqual([B]);
    expect(next.activePageId).toBe(B);
    expect(hasSinglePreview(next)).toBe(true);
  });

  it("replaces the preview in place, keeping the other tabs' order", () => {
    const next = activatePage(
      state(
        [
          [A, true],
          [B, false],
          [C, true],
        ],
        B,
      ),
      D,
    );
    expect(ids(next)).toEqual([A, D, C]);
    expect(openPageTab(next, D)).toEqual({ pageId: D, pinned: false });
    expect(next.activePageId).toBe(D);
  });

  it("appends a preview when every existing tab is pinned", () => {
    const next = activatePage(
      state(
        [
          [A, true],
          [B, true],
        ],
        A,
      ),
      C,
    );
    expect(ids(next)).toEqual([A, B, C]);
    expect(previewPageTab(next)?.pageId).toBe(C);
    expect(next.activePageId).toBe(C);
  });

  it("pins only the preview tab, in place", () => {
    const pinned = pinPageTab(
      state(
        [
          [A, true],
          [B, false],
          [C, true],
        ],
        B,
      ),
      B,
    );
    expect(ids(pinned)).toEqual([A, B, C]);
    expect(openPageTab(pinned, B)).toEqual({ pageId: B, pinned: true });
    expect(pinned.activePageId).toBe(B);
    expect(previewPageTab(pinned)).toBeUndefined();
    expect(hasSinglePreview(pinned)).toBe(true);
  });

  it("ignores a pin on a page that is not the preview", () => {
    const original = state(
      [
        [A, true],
        [B, false],
      ],
      A,
    );
    expect(pinPageTab(original, A)).toBe(original);
    expect(pinPageTab(original, C)).toBe(original);
  });

  it("toggles a background page pin without moving the active page", () => {
    const original = state(
      [
        [A, true],
        [B, false],
      ],
      B,
    );
    // A page with no tab is appended pinned; the preview and active stay put.
    const pinned = togglePageTabPin(original, C);
    expect(ids(pinned)).toEqual([A, B, C]);
    expect(openPageTab(pinned, C)).toEqual({ pageId: C, pinned: true });
    expect(pinned.activePageId).toBe(B);
    expect(hasSinglePreview(pinned)).toBe(true);

    // Unpinning that background tab drops it while a preview exists.
    const unpinned = togglePageTabPin(pinned, C);
    expect(ids(unpinned)).toEqual([A, B]);
    expect(unpinned.activePageId).toBe(B);

    // The preview itself pins in place and unpins back to a preview.
    const previewPinned = togglePageTabPin(original, B);
    expect(openPageTab(previewPinned, B)).toEqual({ pageId: B, pinned: true });
    expect(previewPinned.activePageId).toBe(B);
    const previewUnpinned = togglePageTabPin(previewPinned, B);
    expect(openPageTab(previewUnpinned, B)).toEqual({ pageId: B, pinned: false });
    expect(hasSinglePreview(previewUnpinned)).toBe(true);
  });

  it("unpins the active tab to a preview instead of closing the last tab", () => {
    const only = togglePageTabPin(state([[A, true]], A), A);
    expect(only.tabs).toEqual([{ pageId: A, pinned: false }]);
    expect(only.activePageId).toBe(A);

    const demoted = togglePageTabPin(
      state(
        [
          [A, true],
          [B, false],
          [C, true],
        ],
        A,
      ),
      A,
    );
    expect(ids(demoted)).toEqual([A, C]);
    expect(openPageTab(demoted, A)).toEqual({ pageId: A, pinned: false });
    expect(demoted.activePageId).toBe(A);
    expect(hasSinglePreview(demoted)).toBe(true);
  });

  it("activates an existing preview without changing the tab list", () => {
    const original = state(
      [
        [A, false],
        [B, true],
      ],
      B,
    );
    const next = activatePage(original, A);
    expect(next.tabs).toBe(original.tabs);
    expect(next.activePageId).toBe(A);
  });

  it("leaves the preview untouched when a pinned page is activated", () => {
    const original = state(
      [
        [A, false],
        [B, true],
      ],
      A,
    );
    const next = activatePage(original, B);
    expect(next.tabs).toBe(original.tabs);
    expect(next.activePageId).toBe(B);
    expect(previewPageTab(next)?.pageId).toBe(A);
  });

  it("closes a non-active tab without changing the current page", () => {
    const original = state(
      [
        [A, false],
        [B, true],
      ],
      A,
    );
    const result = closePageTab(original, B);
    expect(result.closed).toBe(true);
    expect(ids(result.state)).toEqual([A]);
    expect(result.state.activePageId).toBe(A);
  });

  it("closes the active tab onto the tab now at the same index", () => {
    const result = closePageTab(
      state(
        [
          [A, true],
          [B, false],
          [C, true],
        ],
        B,
      ),
      B,
    );
    expect(result.closed).toBe(true);
    expect(ids(result.state)).toEqual([A, C]);
    expect(result.state.activePageId).toBe(C);
  });

  it("closes the last active tab onto the tab before it", () => {
    const result = closePageTab(
      state(
        [
          [A, true],
          [B, true],
          [C, false],
        ],
        C,
      ),
      C,
    );
    expect(ids(result.state)).toEqual([A, B]);
    expect(result.state.activePageId).toBe(B);
  });

  it("never closes the last remaining tab", () => {
    const original = state([[A, false]], A);
    const result = closePageTab(original, A);
    expect(result.closed).toBe(false);
    expect(result.state).toBe(original);
  });

  it("prunes tabs whose page no longer exists and keeps the active tab", () => {
    const original = state(
      [
        [A, false],
        [B, true],
        [C, true],
      ],
      A,
    );
    const result = prunePageTabs(original, new Set([A, C]), A);
    expect(ids(result.state)).toEqual([A, C]);
    expect(result.state.activePageId).toBe(A);
    expect(result.activatePageId).toBeNull();
  });

  it("activates the nearest remaining tab when the active tab is pruned", () => {
    // B is active and removed; the tab now at index 1 is C.
    const result = prunePageTabs(
      state(
        [
          [A, true],
          [B, false],
          [C, true],
        ],
        B,
      ),
      new Set([A, C]),
      C,
    );
    expect(ids(result.state)).toEqual([A, C]);
    expect(result.state.activePageId).toBe(C);
    expect(result.activatePageId).toBe(C);
  });

  it("opens the still-selected page as preview when every tab is pruned", () => {
    const result = prunePageTabs(state([[B, false]], B), new Set([A, C]), C);
    expect(result.state).toEqual({ tabs: [{ pageId: C, pinned: false }], activePageId: C });
    expect(result.activatePageId).toBe(C);
  });

  it("clears the open set when every tab and every page is gone", () => {
    const result = prunePageTabs(state([[B, false]], B), new Set(), null);
    expect(result.state).toEqual(emptyOpenPages());
    expect(result.activatePageId).toBeNull();
  });

  it("seeds a fresh preview when the project switches", () => {
    const previous = activatePage(seedOpenPages(A), B);
    expect(ids(previous)).toEqual([B]);
    expect(seedOpenPages(C)).toEqual({ tabs: [{ pageId: C, pinned: false }], activePageId: C });
  });

  it("keeps tab order stable when pages reorder elsewhere", () => {
    // Tab order is creation order and is independent of the project page list.
    const original = state(
      [
        [C, true],
        [A, false],
        [B, true],
      ],
      A,
    );
    const unchanged = prunePageTabs(original, new Set([A, B, C]), A);
    expect(unchanged.state).toBe(original);
    expect(ids(activatePage(original, B))).toEqual([C, A, B]);
  });

  it("keeps at most one preview through every operation", () => {
    let value = seedOpenPages(A);
    value = activatePage(value, B);
    value = pinPageTab(value, B);
    value = activatePage(value, C);
    value = activatePage(value, D);
    value = closePageTab(value, C).state;
    value = prunePageTabs(value, new Set([A, B, D]), D).state;
    expect(hasSinglePreview(value)).toBe(true);
    expect(value.tabs.filter((tab) => !tab.pinned).length).toBeLessThanOrEqual(1);
  });
});

describe("open-page tab cycling", () => {
  it("maps only the Ctrl+Tab chords to a direction", () => {
    expect(tabCycleDirection({ key: "Tab", ctrlKey: true })).toBe(1);
    expect(tabCycleDirection({ key: "Tab", ctrlKey: true, shiftKey: true })).toBe(-1);
    expect(tabCycleDirection({ key: "Tab", metaKey: true })).toBe(1);
    expect(tabCycleDirection({ key: "Tab" })).toBeNull();
    expect(tabCycleDirection({ key: "Tab", ctrlKey: true, altKey: true })).toBeNull();
    expect(tabCycleDirection({ key: "ArrowRight", ctrlKey: true })).toBeNull();
  });

  it("cycles forward and back between the middle tabs", () => {
    const three = state(
      [
        [A, true],
        [B, true],
        [C, false],
      ],
      B,
    );
    expect(cyclePageTab(three, 1)).toBe(C);
    expect(cyclePageTab(three, -1)).toBe(A);
  });

  it("wraps around both ends", () => {
    const three = state(
      [
        [A, true],
        [B, true],
        [C, false],
      ],
      C,
    );
    expect(cyclePageTab(three, 1)).toBe(A);
    const first = state(
      [
        [A, true],
        [B, true],
        [C, false],
      ],
      A,
    );
    expect(cyclePageTab(first, -1)).toBe(C);
  });

  it("never re-activates a single tab and is empty with no tabs", () => {
    expect(cyclePageTab(seedOpenPages(A), 1)).toBeNull();
    expect(cyclePageTab(seedOpenPages(A), -1)).toBeNull();
    expect(cyclePageTab(emptyOpenPages(), 1)).toBeNull();
  });

  it("enters at the first or last tab when the active page is not open", () => {
    const three = state(
      [
        [A, true],
        [B, true],
        [C, true],
      ],
      null,
    );
    expect(cyclePageTab(three, 1)).toBe(A);
    expect(cyclePageTab(three, -1)).toBe(C);
  });
});

describe("open-pages wheel normalisation", () => {
  it("uses a plain vertical wheel to scroll the row horizontally", () => {
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: 120 })).toBe(120);
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: -120 })).toBe(-120);
  });

  it("uses a horizontal wheel or trackpad delta directly", () => {
    expect(horizontalWheelScroll({ deltaX: 48, deltaY: 0 })).toBe(48);
    expect(horizontalWheelScroll({ deltaX: -48, deltaY: 6 })).toBe(-48);
  });

  it("turns Shift+wheel into the larger axis", () => {
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: 90, shiftKey: true })).toBe(90);
    expect(horizontalWheelScroll({ deltaX: 60, deltaY: 0, shiftKey: true })).toBe(60);
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: 0, shiftKey: true })).toBeNull();
  });

  it("converts line and page delta modes to pixels", () => {
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(48);
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: 2, deltaMode: 2 }, 600)).toBe(1200);
    expect(horizontalWheelScroll({ deltaX: 0, deltaY: 0 })).toBeNull();
  });
});

describe("page-card pin gesture", () => {
  const project = {};

  it("pins on a quick second unmodified click on the same page", () => {
    const gesture = new PageCardPinGesture();
    expect(gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1000)).toBe(false);
    expect(
      gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1000 + PAGE_CARD_PIN_MS),
    ).toBe(true);
  });

  it("does not pin a slow second click, a different page or a modified click", () => {
    const gesture = new PageCardPinGesture();
    gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1000);
    expect(
      gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1001 + PAGE_CARD_PIN_MS),
    ).toBe(false);
    gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 2000);
    expect(gesture.shouldPin({ project, pageId: B, title: false, plain: true }, 2001)).toBe(false);
    gesture.shouldPin({ project, pageId: A, title: false, plain: false }, 3000);
    expect(gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 3001)).toBe(false);
  });

  it("accepts a 450 ms pair and rejects a 700 ms pair", () => {
    const gesture = new PageCardPinGesture();
    gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1000);
    expect(gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1450)).toBe(true);
    gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 2000);
    expect(gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 2700)).toBe(false);
  });

  it("keeps a double-click on the page name for rename", () => {
    const gesture = new PageCardPinGesture();
    gesture.shouldPin({ project, pageId: A, title: true, plain: true }, 1000);
    expect(gesture.shouldPin({ project, pageId: A, title: true, plain: true }, 1001)).toBe(false);
  });

  it("starts over after a pin and across project sessions", () => {
    const gesture = new PageCardPinGesture();
    gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1000);
    expect(gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1001)).toBe(true);
    expect(gesture.shouldPin({ project, pageId: A, title: false, plain: true }, 1002)).toBe(false);
    expect(gesture.shouldPin({ project: {}, pageId: A, title: false, plain: true }, 1003)).toBe(
      false,
    );
  });
});

describe("session tab reorder and move", () => {
  const original = state(
    [
      [A, true],
      [B, false],
      [C, true],
    ],
    B,
  );

  it("moves one tab to an insertion index without touching the active page", () => {
    const next = reorderPageTab(original, A, 3);
    expect(ids(next)).toEqual([B, C, A]);
    expect(next.activePageId).toBe(B);
    expect(openPageTab(next, A)).toEqual({ pageId: A, pinned: true });
  });

  it("clamps an insertion index at both ends of the list", () => {
    expect(ids(reorderPageTab(original, A, -5))).toEqual([A, B, C]);
    expect(ids(reorderPageTab(original, A, 99))).toEqual([B, C, A]);
  });

  it("keeps the tab's pinned state and returns the same state for a no-op", () => {
    const next = reorderPageTab(original, B, 3);
    expect(ids(next)).toEqual([A, C, B]);
    expect(openPageTab(next, B)).toEqual({ pageId: B, pinned: false });
    expect(reorderPageTab(original, B, 1)).toBe(original);
    expect(reorderPageTab(original, B, 2)).toBe(original);
    expect(reorderPageTab(original, D, 0)).toBe(original);
  });

  it("moves one position with the menu rule and stops at both ends", () => {
    expect(ids(movePageTab(original, B, -1))).toEqual([B, A, C]);
    expect(ids(movePageTab(original, B, 1))).toEqual([A, C, B]);
    expect(movePageTab(original, A, -1)).toBe(original);
    expect(movePageTab(original, C, 1)).toBe(original);
    expect(pageTabCanMove(original, A, -1)).toBe(false);
    expect(pageTabCanMove(original, A, 1)).toBe(true);
    expect(pageTabCanMove(original, C, 1)).toBe(false);
    expect(pageTabCanMove(original, D, 1)).toBe(false);
  });
});

describe("page-card drag to pin", () => {
  it("pins only a moved mouse or pen drop over the row", () => {
    expect(pinDropPage({ pageId: A, moved: true, overRow: true, pointerType: "mouse" })).toBe(A);
    expect(pinDropPage({ pageId: A, moved: true, overRow: true, pointerType: "pen" })).toBe(A);
    expect(
      pinDropPage({ pageId: A, moved: false, overRow: true, pointerType: "mouse" }),
    ).toBeNull();
    expect(
      pinDropPage({ pageId: A, moved: true, overRow: false, pointerType: "mouse" }),
    ).toBeNull();
    expect(pinDropPage({ pageId: A, moved: true, overRow: true, pointerType: "touch" })).toBeNull();
    expect(
      pinDropPage({ pageId: null, moved: true, overRow: true, pointerType: "mouse" }),
    ).toBeNull();
  });
});
