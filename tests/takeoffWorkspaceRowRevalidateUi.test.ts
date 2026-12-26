// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache } from "../src/features/schedules";
import { removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { pageIdFor } from "./helpers/pages";
import {
  addScheduleEntry,
  length,
  makeWorkspaceProject,
  measureLayerId,
  mountWorkspace,
  panel,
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
const groupRowFor = (row: HTMLElement): HTMLElement | null => {
  let current = row.previousElementSibling;
  while (current) {
    if (current.classList.contains("schedules-group-row")) return current as HTMLElement;
    current = current.previousElementSibling;
  }
  return null;
};
const setInput = (input: HTMLInputElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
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

describe("Mängdscheman row selection revalidation", () => {
  it("keeps group rows unselectable and revalidates selection across collapse", () => {
    const project = makeWorkspaceProject("project_row_groups");
    project.spaces = [];
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    length(project, "item_beam", { label: "Beam A", categoryId: floor.id });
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

    const groupRows = [
      ...view().querySelectorAll<HTMLElement>(".schedules-group-row"),
    ] as HTMLElement[];
    expect(groupRows).toHaveLength(2);
    for (const group of groupRows) {
      expect(group.dataset.rowId).toBeUndefined();
      expect(group.getAttribute("tabindex")).toBeNull();
      expect(group.getAttribute("aria-selected")).toBeNull();
    }
    const originalSelected = selectedRowNodes()[0];
    expect(originalSelected).toBeTruthy();
    const selectedBefore = originalSelected.dataset.rowId;
    const ownGroup = groupRowFor(originalSelected)!;
    const ownKey = ownGroup.dataset.groupKey!;
    groupRows.find((group) => group !== ownGroup)!.click();
    expect(selectedRowNodes().map((node) => node.dataset.rowId)).toEqual([selectedBefore]);
    expect(mounted.controller.session.selectedRowIds).toEqual([selectedBefore]);

    ownGroup.querySelector<HTMLButtonElement>(".schedules-group-toggle")!.click();
    expect(mounted.controller.session.collapsedGroups.sched_hub).toEqual([ownKey]);
    const visibleAfterCollapse = rowNodes();
    expect(visibleAfterCollapse.length).toBeGreaterThan(0);
    expect(visibleAfterCollapse.map((node) => node.dataset.rowId)).not.toContain(selectedBefore);
    expect(mounted.controller.session.selectedRowIds).toEqual([
      selectedRowNodes()[0].dataset.rowId,
    ]);
    expect(selectedRowNodes()).toHaveLength(1);

    const otherGroup = [...view().querySelectorAll<HTMLElement>(".schedules-group-row")].find(
      (group) => group.dataset.groupKey !== ownKey,
    )!;
    otherGroup.querySelector<HTMLButtonElement>(".schedules-group-toggle")!.click();
    expect(rowNodes()).toHaveLength(0);
    expect(mounted.controller.session.selectedRowIds).toEqual([]);

    [...view().querySelectorAll<HTMLElement>(".schedules-group-row")]
      .find((group) => group.dataset.groupKey === ownKey)!
      .querySelector<HTMLButtonElement>(".schedules-group-toggle")!
      .click();
    expect(mounted.controller.session.selectedRowIds).toEqual([selectedBefore]);
    expect(selectedRowNodes().map((node) => node.dataset.rowId)).toEqual([selectedBefore]);
  });

  it("revalidates on filters, search, column changes, schedule switch, deletion and empty results", () => {
    const project = makeWorkspaceProject("project_row_revalidate");
    project.spaces = [];
    const wall = project.layers
      .flatMap((layer) => layer.items)
      .find((item) => item.id === "item_wall")!;
    wall.label = "Wall A";
    length(project, "item_door", { label: "Door B" });
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    addScheduleEntry(project, "sched_second", "Second table");
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    const firstId = "measurement:item_wall";
    const secondId = "measurement:item_door";
    const firstLabel = rowById(firstId)!.querySelector("td")!.textContent!.trim();

    rowById(secondId)!.click();
    expect(mounted.controller.session.selectedRowIds).toEqual([secondId]);
    view().querySelector<HTMLButtonElement>(".tws-sched-columns")!.click();
    view()
      .querySelector<HTMLInputElement>('.tws-sched-cols-pop input[data-column-id="c2"]')!
      .click();
    expect(mounted.controller.session.selectedRowIds).toEqual([secondId]);
    expect(rowById(secondId)!.getAttribute("aria-selected")).toBe("true");

    const search = view().querySelector<HTMLInputElement>("#tws-sched-row-search")!;
    setInput(search, firstLabel);
    expect(rowNodes().map((node) => node.dataset.rowId)).toEqual([firstId]);
    expect(mounted.controller.session.selectedRowIds).toEqual([firstId]);
    setInput(search, "no-such-row");
    expect(rowNodes()).toHaveLength(0);
    expect(view().querySelector(".tws-sched-filtered-empty")).toBeTruthy();
    expect(mounted.controller.session.selectedRowIds).toEqual([]);
    view().querySelector<HTMLButtonElement>(".tws-sched-empty-reset")!.click();
    expect(rowNodes()).toHaveLength(2);
    expect(mounted.controller.session.selectedRowIds).toEqual([firstId]);

    rowById(secondId)!.click();
    view()
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_second"]')!
      .click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_second");
    expect(mounted.controller.session.selectedRowIds).toEqual([firstId]);
    expect(selectedRowNodes().map((node) => node.dataset.rowId)).toEqual([firstId]);

    store.mutate((current) => {
      removeItem(current, measureLayerId(current), "item_wall");
    }, "change");
    expect(rowNodes().map((node) => node.dataset.rowId)).toEqual([secondId]);
    expect(mounted.controller.session.selectedRowIds).toEqual([secondId]);
    expect(selectedRowNodes()[0].dataset.rowId).toBe(secondId);

    store.mutate((current) => {
      removeItem(current, measureLayerId(current), "item_door");
    }, "change");
    expect(rowNodes()).toHaveLength(0);
    expect(mounted.controller.session.selectedRowIds).toEqual([]);
    expect(view().querySelector(".schedules-empty")).toBeTruthy();
  });

  it("keeps selection, focus and navigation active in view-only across re-render", () => {
    const project = makeWorkspaceProject("project_row_viewonly");
    project.spaces = [];
    length(project, "item_door", { label: "Door B" });
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = snapshot();
    const navigateToItem = vi.fn();
    mounted = mountWorkspace({ navigateToItem });
    expect(openTakeoffWorkspace()).toBe(true);
    expect(mounted.host.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);

    const second = rowById("measurement:item_door")!;
    second.focus();
    second.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_door"]);
    expect(document.activeElement).toBe(second);
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);

    mounted.controller.refresh();
    const refreshed = rowById("measurement:item_door")!;
    expect(refreshed).not.toBe(second);
    expect(document.activeElement).toBe(refreshed);
    expect(refreshed.classList.contains("is-selected")).toBe(true);
    expect(refreshed.getAttribute("aria-selected")).toBe("true");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_door"]);

    refreshed.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_door");
    expect(mounted.host.hidden).toBe(true);
    expect(snapshot()).toEqual(before);
  });
});
