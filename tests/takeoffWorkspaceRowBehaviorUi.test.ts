// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache } from "../src/features/schedules";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { pageIdFor } from "./helpers/pages";
import {
  addScheduleEntry,
  area,
  key,
  length,
  makeWorkspaceProject,
  measureLayerId,
  mountWorkspace,
  panel,
  room,
  snapshot,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;

const view = (): HTMLElement => panel(mounted!.host, "schedules");
const rowNodes = (): HTMLElement[] => [
  ...view().querySelectorAll<HTMLElement>(
    ".schedules-table:not(.schedules-built-in) tbody .schedules-row[data-row-id]",
  ),
];
const selectedRowNodes = (): HTMLElement[] =>
  rowNodes().filter((node) => node.getAttribute("aria-selected") === "true");
const rowById = (id: string): HTMLElement | null =>
  view().querySelector<HTMLElement>(`.schedules-row[data-row-id="${id}"]`);
const doubleClick = (row: HTMLElement): void => {
  row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
};

afterEach(() => {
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

describe("Mängdscheman row selection and navigation", () => {
  it("selects the first row by default and click/Enter/Space select without navigating", () => {
    const project = makeWorkspaceProject("project_row_select");
    project.spaces = [];
    length(project, "item_door", { label: "Door B" });
    store.setProject(project, null);
    const before = snapshot();
    const navigateToItem = vi.fn();
    mounted = mountWorkspace({ navigateToItem });
    expect(openTakeoffWorkspace()).toBe(true);

    const [first, second] = rowNodes();
    expect([first.dataset.rowId, second.dataset.rowId]).toEqual([
      "measurement:item_wall",
      "measurement:item_door",
    ]);
    expect(view().querySelector(".schedules-row-link")).toBeNull();
    expect(first.tabIndex).toBe(0);
    expect(first.getAttribute("role")).toBe("row");
    expect(first.getAttribute("aria-selected")).toBe("true");
    expect(first.classList.contains("is-selected")).toBe(true);
    expect(first.classList.contains("is-interactive")).toBe(true);
    expect(second.getAttribute("aria-selected")).toBe("false");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_wall"]);

    const wrap = view().querySelector(".schedules-table-wrap");
    second.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_door"]);
    expect(selectedRowNodes().map((node) => node.dataset.rowId)).toEqual(["measurement:item_door"]);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(document.activeElement).toBe(second);
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);

    first.focus();
    const enter = key(first, "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_wall"]);
    expect(document.activeElement).toBe(first);
    expect(navigateToItem).not.toHaveBeenCalled();

    second.focus();
    const space = key(second, " ");
    expect(space.defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_door"]);
    expect(document.activeElement).toBe(second);
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
  });

  it("navigates measurement and space rows on double-click only and closes the workspace", () => {
    const project = makeWorkspaceProject("project_row_navigate");
    project.spaces = [];
    room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(1) });
    room(project, "space_empty", "Empty", { pageId: pageIdFor(2) });
    area(project, "item_slab", {
      label: "Slab",
      pageId: pageIdFor(1),
      spaceId: "space_kitchen",
    });
    addScheduleEntry(project, "sched_spaces", "Rooms", "spaces");
    store.setProject(project, null);
    const before = snapshot();
    const navigateToItem = vi.fn();
    const goToPage = vi.fn();
    mounted = mountWorkspace({ navigateToItem, goToPage });
    expect(openTakeoffWorkspace()).toBe(true);

    const wallRow = rowById("measurement:item_wall")!;
    wallRow.click();
    expect(navigateToItem).not.toHaveBeenCalled();
    doubleClick(wallRow);
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_wall");
    expect(mounted.host.hidden).toBe(true);

    navigateToItem.mockClear();
    expect(openTakeoffWorkspace()).toBe(true);
    view()
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_spaces"]')!
      .click();
    const kitchenRow = rowById("space:space_kitchen")!;
    kitchenRow.click();
    expect(navigateToItem).not.toHaveBeenCalled();
    doubleClick(kitchenRow);
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_slab");
    expect(mounted.host.hidden).toBe(true);

    navigateToItem.mockClear();
    expect(openTakeoffWorkspace()).toBe(true);
    const emptyRow = rowById("space:space_empty")!;
    doubleClick(emptyRow);
    expect(goToPage).toHaveBeenCalledWith(2);
    expect(mounted.host.hidden).toBe(true);
    expect(snapshot()).toEqual(before);
  });
});
