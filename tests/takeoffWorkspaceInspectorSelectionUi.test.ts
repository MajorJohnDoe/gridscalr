// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import {
  MEASUREMENT_COLUMNS,
  cleanupInspectorTest,
  inspectorElement,
  inspectorQuery,
  measurementProject,
  scheduleRow,
  scheduleView,
  setInput,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  key,
  length,
  measureLayerId,
  mountWorkspace,
  readinessProject,
  snapshot,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;
const view = (): HTMLElement => scheduleView(mounted!);
const inspector = (): HTMLElement => inspectorElement(mounted!);
const q = <T extends HTMLElement>(selector: string): T | null =>
  inspectorQuery<T>(mounted!, selector);
const row = (id: string): HTMLElement | null => scheduleRow(mounted!, id);

afterEach(() => {
  cleanupInspectorTest(mounted);
  mounted = null;
});

describe("Mängdscheman Radens underlag inspector — selection and overlays", () => {
  it("updates inspector on grouping overlay, columns and search without full table re-render", () => {
    const project = measurementProject("project_insp_overlay");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    area(project, "item_room", {
      label: "Room slab",
      categoryId: floor.id,
      room: "Office",
    });
    const schedule = addScheduleEntry(project, "sched_overlay", "Overlay", "measurements", {
      columns: MEASUREMENT_COLUMNS,
      groupBy: "category",
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(q(".tws-underlag-sub")?.textContent).toContain(
      t("takeoffWorkspace.inspector.partGrouped", {
        field: t("schedules.field.category"),
        value: floor.name,
      }),
    );
    expect(schedule.groupBy).toBe("category");
    const wrap = view().querySelector<HTMLElement>(".schedules-table-wrap");
    const groupSelect = view().querySelector<HTMLSelectElement>(".tws-sched-group")!;
    groupSelect.value = "room";
    groupSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(q(".tws-underlag-sub")?.textContent).toContain(
      t("takeoffWorkspace.inspector.partGrouped", {
        field: t("schedules.field.room"),
        value: "Office",
      }),
    );
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_room"]);
    expect(q("h3")?.textContent).toBe("Room slab");
    expect(view().querySelector(".schedules-table-wrap")).not.toBe(wrap);

    const search = view().querySelector<HTMLInputElement>("#tws-sched-row-search")!;
    setInput(search, "no-such-row");
    expect(inspector().querySelector("h3")).toBeNull();
    expect(q(".tws-underlag-empty")?.textContent).toBe(t("takeoffWorkspace.inspector.emptyNoRow"));
    expect(mounted.controller.session.selectedRowIds).toEqual([]);
    view().querySelector<HTMLButtonElement>(".tws-sched-empty-reset")!.click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Room slab");
    expect(inspector().querySelector(".tws-underlag-included")).toBeTruthy();

    view().querySelector<HTMLButtonElement>(".tws-sched-columns")!.click();
    view()
      .querySelector<HTMLInputElement>('.tws-sched-cols-pop input[data-column-id="c2"]')!
      .click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Room slab");
    expect(inspector().querySelector(".tws-underlag-included")).toBeTruthy();
  });

  it("revalidates the inspector when search or group collapse falls back to another visible row", () => {
    const project = measurementProject("project_insp_revalidate");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    length(project, "item_floor", { label: "Floor row", categoryId: floor.id });
    length(project, "item_wall", { label: "Wall row", categoryId: wall.id });
    addScheduleEntry(project, "sched_group", "Grouped", "measurements", {
      columns: MEASUREMENT_COLUMNS,
      groupBy: "category",
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(inspector().querySelector("h3")?.textContent).toBe("Floor row");
    const search = view().querySelector<HTMLInputElement>("#tws-sched-row-search")!;
    setInput(search, "Wall row");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_wall"]);
    expect(inspector().querySelector("h3")?.textContent).toBe("Wall row");
    view().querySelector<HTMLButtonElement>(".tws-sched-empty-reset, .tws-sched-reset")!.click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Wall row");

    row("measurement:item_floor")!.click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Floor row");
    const floorGroup = [...view().querySelectorAll<HTMLElement>(".schedules-group-row")].find(
      (group) => group.textContent?.includes(floor.name),
    );
    floorGroup!.querySelector<HTMLButtonElement>(".schedules-group-toggle")!.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_wall"]);
    expect(inspector().querySelector("h3")?.textContent).toBe("Wall row");
  });

  it("updates inspector on click/Enter/Space selection without replacing the table or losing focus", () => {
    const project = measurementProject("project_insp_selection");
    length(project, "item_a", { label: "Item A" });
    length(project, "item_b", { label: "Item B" });
    addScheduleEntry(project, "sched_select", "Selection", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(inspector().querySelector("h3")?.textContent).toBe("Item A");
    const wrap = view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    wrap.scrollTop = 32;
    const first = row("measurement:item_a")!;
    const second = row("measurement:item_b")!;
    second.focus();
    second.click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Item B");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(document.activeElement).toBe(second);
    expect(wrap.scrollTop).toBe(32);

    first.focus();
    expect(key(first, "Enter").defaultPrevented).toBe(true);
    expect(inspector().querySelector("h3")?.textContent).toBe("Item A");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_a"]);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(document.activeElement).toBe(first);

    second.focus();
    expect(key(second, " ").defaultPrevented).toBe(true);
    expect(inspector().querySelector("h3")?.textContent).toBe("Item B");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(document.activeElement).toBe(second);
    expect(wrap.scrollTop).toBe(32);
    expect(snapshot()).toEqual(before);

    store.mutate((current) => {
      const layer = current.layers.find((entry) => entry.id === measureLayerId(current))!;
      const item = layer.items.find((entry) => entry.id === "item_b")!;
      item.label = "Item B renamed";
    }, "change");
    expect(inspector().querySelector("h3")?.textContent).toBe("Item B renamed");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
  });

  it("renders empty states, resets inspector on project identity change and stays live in view-only", () => {
    const noSchedules = readinessProject("project_insp_empty");
    store.setProject(noSchedules, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(q(".tws-underlag-empty")?.textContent).toBe(
      t("takeoffWorkspace.inspector.emptyNoSchedule"),
    );
    expect(inspector().querySelector("h3")).toBeNull();
    expect(inspector().querySelector(".tws-underlag-footnote")).toBeNull();
    mounted.controller.dispose();
    mounted = null;
    document.querySelectorAll(".toast-stack").forEach((node) => node.replaceChildren());

    const project = measurementProject("project_insp_reset_a");
    length(project, "item_a", { label: "First A" });
    length(project, "item_b", { label: "Second A" });
    addScheduleEntry(project, "sched_reset", "Reset", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    row("measurement:item_b")!.click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Second A");
    store.mutate((current) => {
      const layer = current.layers.find((entry) => entry.id === measureLayerId(current))!;
      layer.items.find((entry) => entry.id === "item_b")!.label = "Second A edited";
    }, "change");
    expect(inspector().querySelector("h3")?.textContent).toBe("Second A edited");

    const next = readinessProject("project_insp_reset_b");
    length(next, "item_next", { label: "Next project row" });
    addScheduleEntry(next, "sched_next", "Next", "measurements", { columns: MEASUREMENT_COLUMNS });
    store.setProject(next, null);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_next"]);
    expect(inspector().querySelector("h3")?.textContent).toBe("Next project row");
    expect(inspector().querySelector(".tws-underlag-footnote")).toBeTruthy();

    store.setReadOnly(true);
    const before = snapshot();
    const rowNode = row("measurement:item_next")!;
    rowNode.focus();
    rowNode.click();
    expect(inspector().querySelector("h3")?.textContent).toBe("Next project row");
    expect(inspector().querySelector(".tws-underlag-included")).toBeTruthy();
    expect(document.activeElement).toBe(rowNode);
    expect(snapshot()).toEqual(before);
  });
});
