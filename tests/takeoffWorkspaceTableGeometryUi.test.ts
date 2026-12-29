// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import {
  clearScheduleCache,
  SCHEDULE_ROW_HEIGHT,
  settlePanelTable,
} from "../src/features/schedules";
import { removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  length,
  makeWorkspaceProject,
  measureLayerId,
  mountWorkspace,
  nextFrame,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;
type GeometryProperty = "clientHeight" | "scrollTop" | "scrollLeft" | "getBoundingClientRect";
let savedDescriptors: Array<[GeometryProperty, object, PropertyDescriptor | undefined]> = [];
const HEADER_HEIGHT = 39;

function ownerOf(name: GeometryProperty): object {
  let proto: object | null = HTMLElement.prototype;
  while (proto) {
    if (Object.getOwnPropertyDescriptor(proto, name)) return proto;
    proto = Object.getPrototypeOf(proto);
  }
  return HTMLElement.prototype;
}

/** Models a real browser: detached wrappers have no layout and ignore scroll writes. */
function installAttachedGeometry(height = 420, headerHeight = HEADER_HEIGHT): void {
  const positions = new WeakMap<Element, { top: number; left: number }>();
  const position = (node: Element) => {
    let value = positions.get(node);
    if (!value) {
      value = { top: 0, left: 0 };
      positions.set(node, value);
    }
    return value;
  };
  const define = (name: GeometryProperty, descriptor: PropertyDescriptor): void => {
    const owner = ownerOf(name);
    savedDescriptors.push([name, owner, Object.getOwnPropertyDescriptor(owner, name)]);
    Object.defineProperty(owner, name, { configurable: true, ...descriptor });
  };
  const zeroRect = {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    toJSON: () => ({}),
  } as DOMRect;
  const originalRect = savedRectDescriptor();
  define("getBoundingClientRect", {
    value(this: Element) {
      if (this.isConnected && this.matches(".schedules-table thead")) {
        return {
          ...zeroRect,
          height: headerHeight,
          bottom: headerHeight,
        } as DOMRect;
      }
      return originalRect?.value ? originalRect.value.call(this) : zeroRect;
    },
    writable: true,
  });
  define("clientHeight", {
    get(this: Element) {
      return this.isConnected && this.classList.contains("schedules-table-wrap") ? height : 0;
    },
  });
  define("scrollTop", {
    get(this: Element) {
      return position(this).top;
    },
    set(this: Element, value: number) {
      if (!this.isConnected) return;
      position(this).top = Math.max(0, Number(value) || 0);
    },
  });
  define("scrollLeft", {
    get(this: Element) {
      return position(this).left;
    },
    set(this: Element, value: number) {
      if (!this.isConnected) return;
      position(this).left = Math.max(0, Number(value) || 0);
    },
  });
}

function savedRectDescriptor(): PropertyDescriptor | undefined {
  let proto: object | null = HTMLElement.prototype;
  while (proto) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, "getBoundingClientRect");
    if (descriptor) return descriptor;
    proto = Object.getPrototypeOf(proto);
  }
  return undefined;
}

function restoreGeometry(): void {
  for (const [name, owner, descriptor] of savedDescriptors.reverse()) {
    if (descriptor) Object.defineProperty(owner, name, descriptor);
    else delete (owner as Record<string, unknown>)[name];
  }
  savedDescriptors = [];
}

const view = (): HTMLElement => panel(mounted!.host, "schedules");
const wrap = (): HTMLElement => view().querySelector<HTMLElement>(".schedules-table-wrap")!;
const row = (id: string): HTMLElement | null =>
  view().querySelector<HTMLElement>(`.schedules-row[data-row-id="${id}"]`);
const setInput = (input: HTMLInputElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
const DEEP_ID = "measurement:item_bulk_34";
const DEEP_INDEX = 35;

function largeProject(id: string, count = 45) {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  for (let index = 0; index < count; index += 1) {
    length(project, `item_bulk_${String(index).padStart(2, "0")}`, {
      label: `Bulk row ${index}`,
    });
  }
  return project;
}

async function scrollTable(scrollTop: number, scrollLeft = 0): Promise<void> {
  const element = wrap();
  element.scrollTop = scrollTop;
  element.scrollLeft = scrollLeft;
  element.dispatchEvent(new Event("scroll"));
  await nextFrame();
}

function modeledRowView(rowElement: HTMLElement, viewportHeight: number, headerHeight: number) {
  const table = rowElement.closest("table")!;
  const container = rowElement.closest<HTMLElement>(".schedules-table-wrap")!;
  let y = headerHeight;
  for (const tr of table.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
    if (tr === rowElement) {
      const scrollTop = container.scrollTop;
      return {
        top: y,
        bottom: y + SCHEDULE_ROW_HEIGHT,
        visibleTop: scrollTop + headerHeight,
        visibleBottom: scrollTop + viewportHeight,
      };
    }
    if (tr.classList.contains("schedules-spacer")) {
      const cell = tr.querySelector<HTMLElement>("td");
      y += Number.parseFloat(cell?.style.height ?? "0") || 0;
    } else {
      y += SCHEDULE_ROW_HEIGHT;
    }
  }
  throw new Error("row is not inside the table body");
}

afterEach(() => {
  restoreGeometry();
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  clearScheduleCache();
});

describe("Mängdscheman virtual table attached geometry", () => {
  it("restores scrollTop and scrollLeft across column, search and refresh re-renders", () => {
    installAttachedGeometry();
    const project = largeProject("project_table_scroll");
    project.schedules[0].columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(row(DEEP_ID)).toBeNull();
    const initial = wrap();
    initial.scrollTop = DEEP_INDEX * SCHEDULE_ROW_HEIGHT;
    initial.scrollLeft = 90;

    view().querySelector<HTMLButtonElement>(".tws-sched-columns")!.click();
    view()
      .querySelector<HTMLInputElement>('.tws-sched-cols-pop input[data-column-id="c2"]')!
      .click();
    const afterColumn = wrap();
    expect(afterColumn).not.toBe(initial);
    expect(afterColumn.scrollTop).toBe(1435);
    expect(afterColumn.scrollLeft).toBe(90);
    expect(row(DEEP_ID)).toBeTruthy();
    expect(row("measurement:item_wall")).toBeNull();

    setInput(view().querySelector<HTMLInputElement>("#tws-sched-row-search")!, "Bulk");
    expect(wrap().scrollTop).toBe(1435);
    expect(wrap().scrollLeft).toBe(90);
    expect(row(DEEP_ID)).toBeTruthy();

    mounted.controller.refresh();
    expect(wrap().scrollTop).toBe(1435);
    expect(wrap().scrollLeft).toBe(90);
    expect(row(DEEP_ID)).toBeTruthy();
  });

  it("scrolls and focuses a deep row within the virtual window and keeps focus after rAF", async () => {
    installAttachedGeometry();
    const project = largeProject("project_deep_focus");
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(row(DEEP_ID)).toBeNull();
    await scrollTable(DEEP_INDEX * SCHEDULE_ROW_HEIGHT);
    const deep = row(DEEP_ID)!;
    expect(deep).toBeTruthy();
    deep.click();
    expect(deep.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(deep);
    expect(wrap().scrollTop).toBe(1435);

    mounted.controller.refresh();
    const refreshed = row(DEEP_ID)!;
    expect(refreshed).toBeTruthy();
    expect(refreshed).not.toBe(deep);
    expect(refreshed.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(refreshed);
    expect(wrap().scrollTop).toBe(1435);
    await nextFrame();
    expect(row(DEEP_ID)).toBe(refreshed);
    expect(refreshed.isConnected).toBe(true);
    expect(document.activeElement).toBe(refreshed);
  });

  it("scrolls and focuses the selected fallback row when the focused row disappears", async () => {
    installAttachedGeometry();
    const project = largeProject("project_selected_fallback");
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    await scrollTable(DEEP_INDEX * SCHEDULE_ROW_HEIGHT);
    const deep = row(DEEP_ID)!;
    deep.click();
    expect(deep.getAttribute("aria-selected")).toBe("true");
    await scrollTable(0);
    const topRow = row("measurement:item_wall")!;
    topRow.focus();
    expect(topRow.getAttribute("aria-selected")).toBe("false");

    store.mutate((current) => {
      removeItem(current, measureLayerId(current), "item_wall");
    }, "change");
    const fallback = row(DEEP_ID)!;
    expect(fallback).toBeTruthy();
    expect(fallback.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(fallback);
    expect(wrap().scrollTop).toBe(1054);
    const fallbackView = modeledRowView(fallback, 420, HEADER_HEIGHT);
    expect(fallbackView.top).toBeGreaterThanOrEqual(fallbackView.visibleTop);
    expect(fallbackView.bottom).toBeLessThanOrEqual(fallbackView.visibleBottom);
    await nextFrame();
    expect(row(DEEP_ID)).toBe(fallback);
    expect(document.activeElement).toBe(fallback);
  });

  it("scrolls a row above the viewport directly below the sticky header", () => {
    installAttachedGeometry();
    store.setProject(largeProject("project_top_branch"), null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    const container = wrap();
    container.scrollTop = 1500;
    settlePanelTable(container, { focusedRowId: "measurement:item_bulk_10" });
    const target = row("measurement:item_bulk_10")!;
    expect(target).toBeTruthy();
    expect(document.activeElement).toBe(target);
    expect(container.scrollTop).toBe(11 * SCHEDULE_ROW_HEIGHT);
    const targetView = modeledRowView(target, 420, HEADER_HEIGHT);
    expect(targetView.top).toBe(targetView.visibleTop);
    expect(targetView.bottom).toBeLessThanOrEqual(targetView.visibleBottom);
  });

  it("uses the measured sticky header height in bottom-branch fallback scrolling", () => {
    installAttachedGeometry(420, 31);
    store.setProject(largeProject("project_measured_header"), null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    const container = wrap();
    container.scrollTop = 0;
    settlePanelTable(container, {
      focusedRowId: "measurement:missing",
      fallbackRowId: "measurement:item_bulk_20",
    });
    expect(container.scrollTop).toBe(31 + 22 * SCHEDULE_ROW_HEIGHT - 420);
    const target = row("measurement:item_bulk_20")!;
    expect(target).toBeTruthy();
    expect(document.activeElement).toBe(target);
  });

  it("resets scroll and skips stale focus restoration when project identity changes", async () => {
    installAttachedGeometry();
    store.setProject(largeProject("project_identity_a"), null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    await scrollTable(DEEP_INDEX * SCHEDULE_ROW_HEIGHT, 90);
    const oldDeep = row(DEEP_ID)!;
    oldDeep.click();
    expect(document.activeElement).toBe(oldDeep);
    expect(wrap().scrollTop).toBe(1435);
    expect(wrap().scrollLeft).toBe(90);

    store.setProject(largeProject("project_identity_b"), null);
    expect(wrap().scrollTop).toBe(0);
    expect(wrap().scrollLeft).toBe(0);
    expect(row(DEEP_ID)).toBeNull();
    expect(document.activeElement).not.toBe(row(DEEP_ID));
    expect(view().querySelector<HTMLElement>(".schedules-row.is-selected")?.dataset.rowId).toBe(
      "measurement:item_wall",
    );
    await nextFrame();
    expect(wrap().scrollTop).toBe(0);
    expect(wrap().scrollLeft).toBe(0);
  });

  it("restores group toggle focus after a collapse re-render and deferred rAF", async () => {
    installAttachedGeometry();
    const project = makeWorkspaceProject("project_group_focus");
    project.spaces = [];
    const [first, second] = project.categories;
    for (let index = 0; index < 25; index += 1) {
      length(project, `item_a_${index}`, { label: `A ${index}`, categoryId: first.id });
      length(project, `item_b_${index}`, { label: `B ${index}`, categoryId: second.id });
    }
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    schedule.groupBy = "category";
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    const groupRow = (key: string): HTMLElement | null =>
      [...view().querySelectorAll<HTMLElement>(".schedules-group-row")].find(
        (candidate) => candidate.dataset.groupKey === key,
      ) ?? null;
    const toggleFor = (key: string): HTMLButtonElement | null =>
      groupRow(key)?.querySelector<HTMLButtonElement>(".schedules-group-toggle") ?? null;
    const firstToggle = view().querySelector<HTMLButtonElement>(".schedules-group-toggle")!;
    const key = firstToggle.closest<HTMLElement>(".schedules-group-row")!.dataset.groupKey!;
    firstToggle.focus();
    firstToggle.click();
    const nextToggle = toggleFor(key)!;
    expect(nextToggle).toBeTruthy();
    expect(nextToggle).not.toBe(firstToggle);
    expect(nextToggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(nextToggle);
    await nextFrame();
    expect(toggleFor(key)).toBe(nextToggle);
    expect(nextToggle.isConnected).toBe(true);
    expect(document.activeElement).toBe(nextToggle);
  });
});
