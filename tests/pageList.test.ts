// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pageEditTargets, pageMenu } from "../src/features/pageMenu";
import { pageReorder } from "../src/features/pageReorder";
import { PAGE_WINDOW_SIZE, pageWindowState } from "../src/features/pageWindow";
import { pageStatus } from "../src/features/pageStatus";
import { createProject, defaultDocument } from "../src/model/layers";
import { store } from "../src/state/store";
import { refreshPageStatusBadges, renderPages } from "../src/ui/pageList";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { withTestPageIds } from "./helpers/pages";

function projectWithPages(count: number): ReturnType<typeof createProject> {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", count)));
}

interface Mounted {
  refs: ShellRefs;
  actions: PanelActions;
  render: () => void;
}

function mount(): Mounted {
  document.body.innerHTML = "";
  const dockBody = document.createElement("div");
  document.body.append(dockBody);
  const refs = { dockBody, dockTabs: [] } as unknown as ShellRefs;
  const renderRef: { current: () => void } = { current: () => undefined };
  const actions = {
    refresh: () => renderRef.current(),
    goToPage: (page: number) => store.setPage(page),
    getPageSize: () => undefined,
    getPageThumbnail: () => null,
    ensurePageSize: vi.fn(async () => undefined),
    requestPageThumbnail: vi.fn(async () => null),
    reorderPages: vi.fn(),
    addPages: vi.fn(),
    importProjectPages: vi.fn(),
    duplicatePage: vi.fn(),
    duplicatePages: vi.fn(),
    deletePage: vi.fn(),
    deletePages: vi.fn(),
    insertPage: vi.fn(),
    pinPage: vi.fn(),
    togglePinPage: vi.fn(),
    openPageTabInfo: vi.fn((pageId: string) => ({ pinned: pageId === "page_2" })),
  } as unknown as PanelActions;
  const render = () => renderPages(refs, actions);
  renderRef.current = render;
  return { refs, actions, render };
}

function card(refs: ShellRefs, page: number): HTMLElement {
  return refs.dockBody.querySelector<HTMLElement>(`.page-card[data-page="${page}"]`)!;
}

function click(target: HTMLElement, shiftKey = false): void {
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey }));
}

function dblclick(target: HTMLElement, init: MouseEventInit = {}): void {
  target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, ...init }));
}

beforeEach(() => {
  store.project = null;
  store.readOnly = false;
  pageStatus.reset();
  pageWindowState.reset();
  pageReorder.reset();
  localStorage.clear();
});

describe("Pages panel window", () => {
  it("mounts at most one window of cards and reports the range", () => {
    store.setProject(projectWithPages(150), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();

    const cards = refs.dockBody.querySelectorAll(".page-card");
    expect(cards).toHaveLength(PAGE_WINDOW_SIZE);
    const bar = refs.dockBody.querySelector<HTMLElement>(".page-window-bar")!;
    expect(bar.textContent).toContain("Pages 1–120 of 150");
    expect(refs.dockBody.querySelectorAll(".page-window-bar")).toHaveLength(1);
  });

  it("jumps to a page and clamps a Shift range to the mounted window", () => {
    store.setProject(projectWithPages(150), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();

    // Select page 1 as the anchor, then jump far away.
    click(card(refs, 1));
    expect(pageReorder.selectionIds()).toEqual(["page_1"]);

    const input = refs.dockBody.querySelector<HTMLInputElement>(".page-window-input")!;
    input.value = "140";
    input.dispatchEvent(new Event("change"));
    render();
    expect(store.ui.page).toBe(140);
    expect(card(refs, 140)).not.toBeNull();
    expect(refs.dockBody.querySelectorAll(".page-card")).toHaveLength(PAGE_WINDOW_SIZE);

    // Shift-click in the new window must not select the 139 hidden pages
    // between the stale anchor and the click.
    click(card(refs, 100), true);
    expect(pageReorder.selectionIds()).toEqual(["page_100"]);
    expect(refs.dockBody.querySelectorAll(".page-card")).toHaveLength(PAGE_WINDOW_SIZE);
  });

  it("recentres on the current page after Previous/Next and drops the off-window selection", () => {
    store.setProject(projectWithPages(300), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();
    click(card(refs, 1));
    expect(pageReorder.selectionIds()).toEqual(["page_1"]);

    // Previous/Next pins the range without changing the drawing. Page 1 is no
    // longer mounted, so it leaves the selection.
    pageWindowState.shift(300, PAGE_WINDOW_SIZE, "page_1");
    render();
    expect(pageWindowState.startIndex).toBe(PAGE_WINDOW_SIZE);
    expect(card(refs, PAGE_WINDOW_SIZE + 1)).not.toBeNull();
    expect(pageReorder.selectionIds()).toEqual([]);

    // PageDown from the pinned range navigates to page 2 and follows it.
    pageMenu.handleKey(new KeyboardEvent("keydown", { key: "PageDown" }), actions);
    render();
    expect(store.ui.page).toBe(2);
    expect(pageWindowState.startIndex).toBe(0);
    expect(card(refs, 2)).not.toBeNull();
    expect(pageReorder.selectionIds()).toEqual([]);
  });

  it("pins a page card on a quick second click and ignores a double-click on its name", () => {
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();

    // Double-clicking the page name keeps rename; the card pin gesture skips it.
    const title = card(refs, 1).querySelector<HTMLElement>(".page-title")!;
    click(title);
    click(title);
    expect(actions.pinPage).not.toHaveBeenCalled();

    // The first click previews page 2, the quick second click pins that tab.
    click(card(refs, 2));
    expect(store.ui.page).toBe(2);
    click(card(refs, 2));
    expect(actions.pinPage).toHaveBeenCalledWith("page_2");
  });

  it("shows a pin toggle on every card, pressed only where the page is pinned", () => {
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();

    const pins = refs.dockBody.querySelectorAll<HTMLButtonElement>(".page-card-pin");
    expect(pins).toHaveLength(3);
    expect(card(refs, 1).querySelector(".page-card-pin")?.getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(card(refs, 2).querySelector(".page-card-pin")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(card(refs, 2).querySelector(".page-card-pin")?.getAttribute("aria-label")).toBe(
      "Unpin page: Page 2",
    );
    expect(card(refs, 3).querySelector(".page-card-pin")?.getAttribute("aria-label")).toBe(
      "Pin page: Page 3",
    );
    const pin = card(refs, 3).querySelector<HTMLButtonElement>(".page-card-pin")!;
    expect(pin.tabIndex).toBe(0);
    pin.focus();
    expect(document.activeElement).toBe(pin);
  });

  it("toggles the pin from the icon without selecting the page or pinning by gesture", () => {
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();

    const pin = card(refs, 3).querySelector<HTMLElement>(".page-card-pin")!;
    click(pin);
    expect(actions.togglePinPage).toHaveBeenCalledWith("page_3");
    expect(actions.pinPage).not.toHaveBeenCalled();
    expect(store.ui.page).toBe(1);
    expect(pageReorder.selectionIds()).toEqual([]);

    // A double-click on the icon itself is not the card pin gesture either.
    dblclick(pin);
    expect(actions.togglePinPage).toHaveBeenCalledTimes(1);
    expect(actions.pinPage).not.toHaveBeenCalled();
    expect(store.ui.page).toBe(1);
  });

  it("reflects a gesture pin on the icon after the panel resyncs", () => {
    const pinned = new Set<string>();
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    vi.mocked(actions.pinPage).mockImplementation((pageId: string) => {
      pinned.add(pageId);
    });
    actions.openPageTabInfo = (pageId) => ({ pinned: pinned.has(pageId) });
    render();
    expect(card(refs, 2).querySelector(".page-card-pin")?.getAttribute("aria-pressed")).toBe(
      "false",
    );

    click(card(refs, 2));
    click(card(refs, 2));
    expect(actions.pinPage).toHaveBeenCalledWith("page_2");
    render();
    expect(card(refs, 2).querySelector(".page-card-pin")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("pins on a native double-click on the card body", () => {
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();

    dblclick(card(refs, 2).querySelector<HTMLElement>(".page-thumb")!);
    expect(actions.pinPage).toHaveBeenCalledWith("page_2");
  });

  it("ignores a modified native double-click", () => {
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();

    dblclick(card(refs, 2).querySelector<HTMLElement>(".page-thumb")!, { ctrlKey: true });
    expect(actions.pinPage).not.toHaveBeenCalled();
  });

  it("keeps a native double-click on the page name for rename", () => {
    store.setProject(projectWithPages(3), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();

    const pageCard = card(refs, 1);
    dblclick(pageCard.querySelector<HTMLElement>(".page-title")!);
    expect(actions.pinPage).not.toHaveBeenCalled();
    expect(pageCard.querySelector(".page-name-input")).not.toBeNull();
  });

  it("counts matching pages when a status filter narrows the list", () => {
    const project = projectWithPages(150);
    project.documents[0].kind = "tiff";
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    pageStatus.setFilter("missingOcr");
    const { refs, render } = mount();
    render();

    const bar = refs.dockBody.querySelector<HTMLElement>(".page-window-bar")!;
    expect(bar.textContent).toContain("Matching pages 1–120 of 150");
    const input = refs.dockBody.querySelector<HTMLInputElement>(".page-window-input")!;
    expect(input.max).toBe("150");
    expect(input.getAttribute("aria-label")).toContain("matching");
    input.value = "130";
    input.dispatchEvent(new Event("change"));
    render();
    expect(store.ui.page).toBe(130);
    expect(card(refs, 130)).not.toBeNull();
  });

  it("moves focus to the current card when the focused page leaves the window", () => {
    store.setProject(projectWithPages(300), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();
    card(refs, 1).querySelector<HTMLElement>(".page-card-main")!.focus();
    expect(document.activeElement).toBe(card(refs, 1).querySelector(".page-card-main"));

    store.setPage(140);
    render();
    expect(
      (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".page-card")?.dataset
        .page,
    ).toBe("140");
  });

  it("keeps one range bar when a filtered status refresh rebuilds the panel", () => {
    store.setProject(projectWithPages(150), "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();
    expect(refs.dockBody.querySelectorAll(".page-window-bar")).toHaveLength(1);
    render();
    render();
    expect(refs.dockBody.querySelectorAll(".page-window-bar")).toHaveLength(1);
  });

  it("drops a Ctrl/Cmd selection when Previous/Next leaves it off-screen", () => {
    const project = projectWithPages(300);
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();
    card(refs, 1).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    card(refs, 2).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    expect(pageReorder.selectionIds()).toEqual(["page_1", "page_2"]);
    expect(pageEditTargets(store.project!, "page_1")).toEqual(["page_1", "page_2"]);

    pageWindowState.shift(300, PAGE_WINDOW_SIZE, "page_1");
    render();
    expect(card(refs, PAGE_WINDOW_SIZE + 1)).not.toBeNull();
    // The stale Ctrl selection cannot reach a bulk delete; only the current
    // page remains as the fallback target.
    expect(pageReorder.selectionIds()).toEqual([]);
    expect(pageEditTargets(store.project!, "page_1")).toEqual(["page_1"]);
  });

  it("drops a selection that a status filter no longer shows", () => {
    const project = projectWithPages(150);
    project.pages[0].state = { scaleLocked: true };
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();
    card(refs, 1).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    card(refs, 5).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    expect(pageReorder.selectionIds()).toEqual(["page_1", "page_5"]);

    pageStatus.setFilter("lockedScale");
    render();
    expect(refs.dockBody.querySelectorAll(".page-card")).toHaveLength(1);
    expect(pageReorder.selectionIds()).toEqual(["page_1"]);
  });

  it("restores focus to the jump field across a filtered status refresh", () => {
    const project = projectWithPages(150);
    project.documents[0].kind = "tiff";
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    pageStatus.setFilter("missingOcr");
    const { refs, actions, render } = mount();
    render();
    const input = refs.dockBody.querySelector<HTMLInputElement>(".page-window-input")!;
    input.focus();
    expect(document.activeElement).toBe(input);

    refreshPageStatusBadges(refs, actions);
    const next = refs.dockBody.querySelector<HTMLInputElement>(".page-window-input")!;
    expect(next).not.toBe(input);
    expect(document.activeElement).toBe(next);
    expect(next.getAttribute("data-page-window-action")).toBe("jump");
  });

  it("hands the pending range focus to the filter when the list empties", () => {
    const { refs, actions, render } = mount();
    // Start from the empty panel so no card focused by an earlier test can
    // supply the focus target this test asserts.
    store.setProject(createProject(), "/tmp/page-list.gridscalr", false);
    render();
    expect(refs.dockBody.querySelector(".page-list-empty")).not.toBeNull();

    const project = projectWithPages(150);
    project.documents[0].kind = "tiff";
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    pageStatus.setFilter("missingOcr");
    render();
    refs.dockBody.querySelector<HTMLInputElement>(".page-window-input")!.focus();

    // The scans gain a text layer, so the filter matches nothing and the range
    // bar that owned the focus is removed with the list.
    project.documents[0].kind = "pdf";
    refreshPageStatusBadges(refs, actions);
    expect(refs.dockBody.querySelector(".page-list")).toBeNull();
    const chip = refs.dockBody.querySelector<HTMLElement>(
      '.page-status-filter[data-filter="missingOcr"]',
    )!;
    expect(document.activeElement).toBe(chip);

    // The cleared request must not pull focus back to a range control on the
    // next render. A one-shot card request names the expected target without
    // depending on `focusedPageId` left by an earlier test; a leaked window
    // request would focus the range control instead.
    pageWindowState.requestFocus("page_1");
    pageStatus.setFilter("all");
    render();
    expect(
      (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".page-card")?.dataset
        .page,
    ).toBe("1");
    expect(document.activeElement?.hasAttribute("data-page-window-action")).toBe(false);
  });

  it("clears a pending range focus when an empty project render replaces the panel", () => {
    const project = projectWithPages(150);
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, render } = mount();
    render();

    // A jump to another page sets the pending range request but lets the host
    // navigate, so the panel has not re-rendered and still holds the request.
    const input = refs.dockBody.querySelector<HTMLInputElement>(".page-window-input")!;
    input.focus();
    input.value = "140";
    input.dispatchEvent(new Event("change"));
    expect(document.activeElement).toBe(input);

    // Every page leaves the project before that render happens, so the empty
    // branch owns the pending request and must clear it.
    store.setProject(createProject(), "/tmp/page-list.gridscalr", false);
    render();
    expect(refs.dockBody.querySelector(".page-list-empty")).not.toBeNull();
    expect(refs.dockBody.querySelector(".page-window-input")).toBeNull();

    // Give the next render an explicit card target: a leaked request would
    // focus the range control instead of the card.
    store.setProject(projectWithPages(150), "/tmp/page-list.gridscalr", false);
    store.ui.page = 1;
    pageWindowState.requestFocus("page_1");
    render();
    expect(refs.dockBody.querySelector(".page-window-input")).not.toBeNull();
    expect(
      (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".page-card")?.dataset
        .page,
    ).toBe("1");
    expect(document.activeElement?.hasAttribute("data-page-window-action")).toBe(false);
  });

  it("keeps a moved block wider than the window when no render mounts it", () => {
    const project = projectWithPages(300);
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    // No panel render means no mounted window for the reveal to clamp against.
    pageReorder.reset();
    const reorder = vi.fn();
    pageReorder.setActions({
      reorder,
      goToPage: () => undefined,
      refresh: () => undefined,
    });
    const select = (pageId: string, shiftKey: boolean) =>
      pageReorder.handleClick(new MouseEvent("click", { shiftKey }), pageId);
    select("page_1", false);
    select("page_150", true);
    expect(pageReorder.selectionIds()).toHaveLength(150);
    expect(PAGE_WINDOW_SIZE).toBeLessThan(150);

    pageReorder.handleKeyDown(
      new KeyboardEvent("keydown", { key: "End", altKey: true }),
      "page_150",
    );
    expect(reorder).toHaveBeenCalledTimes(1);
    // The `: ids` fallback keeps every moved page; without a mounted window it
    // must not clamp the block to PAGE_WINDOW_SIZE.
    expect(pageReorder.selectionIds()).toEqual(
      Array.from({ length: 150 }, (_value, index) => `page_${index + 1}`),
    );
  });

  it("keeps a moved block selected when a render lands before the reveal", async () => {
    const project = projectWithPages(300);
    store.setProject(project, "/tmp/page-list.gridscalr", false);
    store.ui.leftTab = "pages";
    store.ui.page = 1;
    const { refs, actions, render } = mount();
    render();

    // A block that does not contain the page the editor shows: it is mounted
    // at the top, then the move sends it past the end of the window.
    card(refs, 2).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    card(refs, 3).dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    expect(pageReorder.selectionIds()).toEqual(["page_2", "page_3"]);

    let resolveReorder!: () => void;
    const pending = new Promise<void>((resolve) => {
      resolveReorder = resolve;
    });
    vi.mocked(actions.reorderPages).mockImplementation((pageIds, insertionIndex) => {
      // The store applies the move and emits synchronously, so the panel
      // renders while the checkpoint is still awaiting. That render follows the
      // current page and prunes the moved block from the selection.
      store.reorderPages(pageIds, insertionIndex);
      render();
      return pending;
    });

    card(refs, 3).dispatchEvent(
      new KeyboardEvent("keydown", { key: "End", altKey: true, bubbles: true }),
    );
    expect(pageReorder.selectionIds()).toEqual([]);

    resolveReorder();
    await pending;
    // The reveal mounts the block again, and the selection comes with it, so a
    // follow-up bulk command still acts on the moved pages.
    expect(pageReorder.selectionIds()).toEqual(["page_2", "page_3"]);
    expect(pageEditTargets(store.project!, "page_1")).toEqual(["page_2", "page_3"]);
  });
});
