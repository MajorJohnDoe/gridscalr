// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { toastMessages } = vi.hoisted(() => ({ toastMessages: [] as string[] }));
vi.mock("../src/ui/toast", () => ({
  toast: vi.fn((message: string) => {
    toastMessages.push(message);
  }),
}));

import { setSelectionTakeoffExcluded } from "../src/app/selectionActions";
import { TouchInput } from "../src/canvas/pointer/touchInput";
import type { Viewport } from "../src/canvas/viewport";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, SelectionRef } from "../src/model/types";
import { store } from "../src/state/store";
import { markupRowElement } from "../src/ui/markups/rows";
import type { PanelActions } from "../src/ui/panels";
import { showSelectionMenuAt } from "../src/ui/selectionMenu";
import { makeCanvas } from "./helpers/canvasPointer";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

interface Fixture {
  project: Project;
  layerId: string;
  counted: MarkupItem;
  excluded: MarkupItem;
  locked: MarkupItem;
  hidden: MarkupItem;
}

let counter = 0;
function addItem(project: Project, layerId: string, patch: Partial<MarkupItem>): MarkupItem {
  counter += 1;
  const item: MarkupItem = {
    id: `menu_takeoff_${counter}`,
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    categoryId: project.categories[0].id,
    createdAt: NOW,
    updatedAt: NOW,
    ...patch,
  };
  project.layers.find((entry) => entry.id === layerId)!.items.push(item);
  return item;
}

function makeFixture(): Fixture {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  const layerId = layersForKind(project, "measure")[0].id;
  return {
    project,
    layerId,
    counted: addItem(project, layerId, {}),
    excluded: addItem(project, layerId, { excludedFromTakeoff: true }),
    locked: addItem(project, layerId, { locked: true }),
    hidden: addItem(project, layerId, { visible: false }),
  };
}

function refOf(fixture: Fixture, item: MarkupItem): SelectionRef {
  return { layerId: fixture.layerId, itemId: item.id };
}

function actionsStub(overrides: Partial<PanelActions> = {}): PanelActions & {
  setSelectionTakeoffExcluded: ReturnType<typeof vi.fn>;
  showTakeoffExcludedMarkups: ReturnType<typeof vi.fn>;
} {
  return {
    refresh: vi.fn(),
    goToPage: vi.fn(),
    navigateToItem: vi.fn(),
    copySelection: vi.fn(),
    cutSelection: vi.fn(),
    duplicateSelection: vi.fn(),
    pasteSelection: vi.fn(),
    deleteSelection: vi.fn(),
    editSelectedText: vi.fn(),
    editRail: vi.fn(),
    connectToChannel: vi.fn(),
    continuePolyline: vi.fn(),
    moveSelectionToLayer: vi.fn(),
    setSelectionVisible: vi.fn(),
    setSelectionLocked: vi.fn(),
    setSelectionCategory: vi.fn(),
    setSelectionRoom: vi.fn(),
    setSelectionTakeoffExcluded: vi.fn(),
    showTakeoffExcludedMarkups: vi.fn(),
    ...overrides,
  } as unknown as PanelActions & {
    setSelectionTakeoffExcluded: ReturnType<typeof vi.fn>;
    showTakeoffExcludedMarkups: ReturnType<typeof vi.fn>;
  };
}

function menuButtons(): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>(".popover button")];
}

function menuButton(label: string): HTMLButtonElement {
  const found = menuButtons().find((node) => node.textContent?.includes(label));
  if (!found) throw new Error(`menu button not found: ${label}`);
  return found;
}

function openTakeoffSubmenu(): HTMLButtonElement {
  const parent = menuButton("Takeoff");
  parent.click();
  return parent;
}

function submenuOf(parent: HTMLButtonElement): HTMLElement {
  const submenu = parent.parentElement?.querySelector<HTMLElement>(".popover-submenu");
  if (!submenu) throw new Error("takeoff submenu not found");
  return submenu;
}

function keydown(target: Element, init: KeyboardEventInit): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
}

beforeEach(() => {
  store.setReadOnly(false);
  toastMessages.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  store.project = null;
  store.readOnly = false;
  document.body.replaceChildren();
  toastMessages.length = 0;
});

describe("Takeoff submenu state (shared item context menu)", () => {
  it("checks Put back and disables it for an all-included selection", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    store.setSelection(refOf(fixture, fixture.counted));

    showSelectionMenuAt(10, 10, actionsStub());
    const parent = openTakeoffSubmenu();
    expect(parent.getAttribute("aria-haspopup")).toBe("menu");
    expect(parent.getAttribute("aria-expanded")).toBe("true");
    expect(submenuOf(parent).hidden).toBe(false);

    const remove = menuButton("Remove from takeoff");
    expect(remove.disabled).toBe(false);
    expect(remove.getAttribute("aria-pressed")).toBe("false");
    expect(remove.querySelector(".popover-check")).toBeNull();

    const include = menuButton("Put back in takeoff");
    expect(include.disabled).toBe(true);
    expect(include.getAttribute("aria-pressed")).toBe("true");
    expect(include.querySelector(".popover-check")).not.toBeNull();
  });

  it("checks Remove and disables it for an all-excluded selection", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    store.setSelection(refOf(fixture, fixture.excluded));

    showSelectionMenuAt(10, 10, actionsStub());
    openTakeoffSubmenu();

    const remove = menuButton("Remove from takeoff");
    expect(remove.disabled).toBe(true);
    expect(remove.getAttribute("aria-pressed")).toBe("true");
    expect(remove.querySelector(".popover-check")).not.toBeNull();

    const include = menuButton("Put back in takeoff");
    expect(include.disabled).toBe(false);
    expect(include.getAttribute("aria-pressed")).toBe("false");
    expect(include.querySelector(".popover-check")).toBeNull();
  });

  it("leaves both directions enabled and unchecked for a mixed selection", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    store.setSelectionMany([refOf(fixture, fixture.counted), refOf(fixture, fixture.excluded)]);

    showSelectionMenuAt(10, 10, actionsStub());
    openTakeoffSubmenu();

    for (const label of ["Remove from takeoff", "Put back in takeoff"]) {
      const button = menuButton(label);
      expect(button.disabled).toBe(false);
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(button.querySelector(".popover-check")).toBeNull();
    }
  });

  it("disables both directions when nothing actionable is selected", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);

    // All locked: the command would skip everything.
    store.setSelection(refOf(fixture, fixture.locked));
    showSelectionMenuAt(10, 10, actionsStub());
    openTakeoffSubmenu();
    expect(menuButton("Remove from takeoff").disabled).toBe(true);
    expect(menuButton("Put back in takeoff").disabled).toBe(true);

    // Hidden only: already uncounted, the flag must not change silently.
    document.body.replaceChildren();
    store.setSelection(refOf(fixture, fixture.hidden));
    showSelectionMenuAt(10, 10, actionsStub());
    openTakeoffSubmenu();
    expect(menuButton("Remove from takeoff").disabled).toBe(true);
    expect(menuButton("Put back in takeoff").disabled).toBe(true);
  });

  it("is absent for an empty selection and offers Show outside takeoff via the host action", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    store.setSelectionMany([]);

    showSelectionMenuAt(10, 10, actionsStub());
    expect(menuButtons().some((node) => node.textContent?.includes("Takeoff"))).toBe(false);

    document.body.replaceChildren();
    const actions = actionsStub();
    store.setSelection(refOf(fixture, fixture.counted));
    showSelectionMenuAt(10, 10, actions);
    openTakeoffSubmenu();
    menuButton("Show outside takeoff").click();
    expect(actions.showTakeoffExcludedMarkups).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".popover")).toBeNull();
  });

  it("is absent in a view-only session, so no mutation path exists there", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    store.setSelection(refOf(fixture, fixture.counted));
    store.setReadOnly(true);

    showSelectionMenuAt(10, 10, actionsStub());
    const labels = menuButtons().map((node) => node.textContent?.trim() ?? "");
    expect(labels.some((label) => label.includes("Takeoff"))).toBe(false);
    expect(labels.some((label) => label.includes("Remove from takeoff"))).toBe(false);
    expect(labels.some((label) => label.includes("Put back in takeoff"))).toBe(false);
  });

  it("keeps the selection on a selected row and selects an unselected row on contextmenu", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    const actions = actionsStub();
    const layer = fixture.project.layers.find((entry) => entry.id === fixture.layerId)!;
    const countedRow = markupRowElement(
      { item: fixture.counted, layer },
      ["name"],
      actions,
      () => undefined,
    );
    const excludedRow = markupRowElement(
      { item: fixture.excluded, layer },
      ["name"],
      actions,
      () => undefined,
    );
    document.body.append(countedRow, excludedRow);

    store.setSelectionMany([refOf(fixture, fixture.counted), refOf(fixture, fixture.excluded)]);
    excludedRow.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(store.ui.selection).toHaveLength(2);
    openTakeoffSubmenu();
    // Mixed selection after right-clicking a selected row: both directions open.
    expect(menuButton("Remove from takeoff").disabled).toBe(false);
    expect(menuButton("Put back in takeoff").disabled).toBe(false);

    document.body.replaceChildren();
    document.body.append(countedRow);
    store.setSelection(refOf(fixture, fixture.counted));
    countedRow.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(store.ui.selection).toEqual([refOf(fixture, fixture.counted)]);
  });
});

describe("Takeoff submenu through the real host action", () => {
  it("excludes the whole selection as one undo step with the phase-2 toast counts", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    const actions = actionsStub({
      setSelectionTakeoffExcluded: (excluded: boolean) => setSelectionTakeoffExcluded(excluded),
    } as Partial<PanelActions>);
    store.setSelectionMany([
      refOf(fixture, fixture.counted),
      refOf(fixture, fixture.excluded),
      refOf(fixture, fixture.locked),
      refOf(fixture, fixture.hidden),
    ]);

    showSelectionMenuAt(10, 10, actions);
    openTakeoffSubmenu();
    menuButton("Remove from takeoff").click();

    const items = store.project!.layers.flatMap((entry) => entry.items);
    const byId = (id: string) => items.find((entry) => entry.id === id);
    expect(byId(fixture.counted.id)?.excludedFromTakeoff).toBe(true);
    expect(byId(fixture.excluded.id)?.excludedFromTakeoff).toBe(true);
    // Locked and hidden rows keep their flag; the toast reports both skips.
    expect(byId(fixture.locked.id)?.excludedFromTakeoff).toBeUndefined();
    expect(byId(fixture.hidden.id)?.excludedFromTakeoff).toBeUndefined();
    expect(toastMessages).toHaveLength(1);
    expect(toastMessages[0]).toContain("1 item excluded from takeoff.");
    expect(toastMessages[0]).toContain("1 locked item skipped.");
    expect(toastMessages[0]).toContain("1 hidden item skipped");

    expect(store.canUndo).toBe(true);
    store.undo();
    // Undo restores a fresh project object, so re-read through the store.
    const restored = store
      .project!.layers.flatMap((entry) => entry.items)
      .find((entry) => entry.id === fixture.counted.id);
    expect(restored?.excludedFromTakeoff).toBeUndefined();
    expect(store.canUndo).toBe(false);
  });
});

describe("Takeoff submenu keyboard and touch paths", () => {
  it("opens with Shift+F10 on a Markups row and reaches the submenu with arrow keys", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    const actions = actionsStub();
    const layer = fixture.project.layers.find((entry) => entry.id === fixture.layerId)!;
    const row = markupRowElement({ item: fixture.counted, layer }, ["name"], actions, () => {
      return undefined;
    });
    document.body.append(row);

    keydown(row, { key: "F10", shiftKey: true });
    expect(document.querySelector(".popover")).not.toBeNull();

    let current = document.activeElement;
    for (let step = 0; step < 12 && !current?.textContent?.includes("Takeoff"); step += 1) {
      if (!current) break;
      keydown(current, { key: "ArrowDown" });
      current = document.activeElement;
    }
    expect(current?.textContent).toContain("Takeoff");
    expect(current?.getAttribute("aria-haspopup")).toBe("menu");

    keydown(current!, { key: "ArrowRight" });
    expect(current?.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement?.textContent).toContain("Remove from takeoff");

    keydown(document.activeElement!, { key: "ArrowLeft" });
    expect(document.activeElement?.textContent).toContain("Takeoff");
    expect(current?.getAttribute("aria-expanded")).toBe("false");
  });

  it("reaches the same submenu from the canvas touch long-press", () => {
    const fixture = makeFixture();
    store.setProject(fixture.project, null);
    store.setSelection(refOf(fixture, fixture.excluded));
    store.setTool("select");
    const view: Viewport = { page: 1, zoom: 1, panX: 0, panY: 0 };
    const input = new TouchInput(makeCanvas(), {
      viewport: () => view,
      localFromClient: (clientX: number, clientY: number) => ({ x: clientX, y: clientY }),
      capturePointer: () => undefined,
      releasePointer: () => undefined,
      cancelGesture: () => undefined,
      cancelDraft: () => undefined,
      openContextMenu: (clientX: number, clientY: number) => {
        // The CanvasView host lines this up with showCanvasSelectionMenu,
        // which forwards to the shared showSelectionMenuAt used here.
        showSelectionMenuAt(clientX, clientY, actionsStub());
      },
      beginViewGesture: () => undefined,
      endViewGesture: () => undefined,
    });

    vi.useFakeTimers({ now: 10_000 });
    vi.spyOn(performance, "now").mockReturnValue(10_000);
    input.down(
      new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        pointerType: "touch",
        isPrimary: true,
        pointerId: 1,
        clientX: 40,
        clientY: 50,
      }),
    );
    vi.advanceTimersByTime(550);

    expect(document.querySelector(".popover")).not.toBeNull();
    openTakeoffSubmenu();
    const remove = menuButton("Remove from takeoff");
    expect(remove.disabled).toBe(true);
    expect(remove.getAttribute("aria-pressed")).toBe("true");
    expect(menuButton("Put back in takeoff").disabled).toBe(false);
    vi.restoreAllMocks();
  });
});
