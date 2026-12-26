// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { runTakeoffRowSpaceLink } from "../src/features/takeoffWorkspace/controllerSpaceLink";
import { spaceAreas, spaceMeasurements } from "../src/features/spaces";
import { formatNumber } from "../src/i18n/format";
import { t } from "../src/i18n";
import { layersForKind, removeItem } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  MEASUREMENT_COLUMNS,
  SPACE_COLUMNS,
  cleanupInspectorTest,
  directInspector,
  inspectorElement,
  inspectorQuery,
  measurementProject,
  scheduleRow,
  scheduleView,
  spaceProject,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  key,
  length,
  measureLayerId,
  mountWorkspace,
  pill,
  room,
  snapshot,
  toasts,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
import { computeFor } from "./helpers/takeoffWorkspaceRowUnderlag";

let mounted: MountedWorkspace | null = null;
type GeometryProperty = "clientHeight" | "scrollTop" | "scrollLeft";
let savedDescriptors: Array<[GeometryProperty, object, PropertyDescriptor | undefined]> = [];

function installAttachedGeometry(height = 420): void {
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
    let owner: object | null = HTMLElement.prototype;
    while (owner) {
      if (Object.getOwnPropertyDescriptor(owner, name)) break;
      owner = Object.getPrototypeOf(owner);
    }
    owner ??= HTMLElement.prototype;
    savedDescriptors.push([name, owner, Object.getOwnPropertyDescriptor(owner, name)]);
    Object.defineProperty(owner, name, { configurable: true, ...descriptor });
  };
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

function restoreGeometry(): void {
  for (const [name, owner, descriptor] of savedDescriptors.reverse()) {
    if (descriptor) Object.defineProperty(owner, name, descriptor);
    else delete (owner as Record<string, unknown>)[name];
  }
  savedDescriptors = [];
}

const view = (): HTMLElement => scheduleView(mounted!);
const q = <T extends HTMLElement>(selector: string): T | null =>
  inspectorQuery<T>(mounted!, selector);
const toggle = (): HTMLButtonElement => q<HTMLButtonElement>("[data-space-link-toggle]")!;
const option = (spaceId: string): HTMLButtonElement | null =>
  q<HTMLButtonElement>(`[data-space-link-space-id="${spaceId}"]`);
const unlink = (): HTMLButtonElement | null => q<HTMLButtonElement>("[data-space-link-unlink]");
const storedItem = (id = "item_slab", project: Project | null = store.project) =>
  project?.layers.flatMap((layer) => layer.items).find((item) => item.id === id) ?? null;
const lastToast = () => {
  const list = toasts();
  return list[list.length - 1] ?? null;
};

function openSpaceProject(id: string) {
  const project = measurementProject(id);
  const ground = room(project, "space_ground", "Ground", { kind: "building" });
  const kitchen = room(project, "space_kitchen", "Kitchen", { parentId: ground.id });
  const hall = room(project, "space_hall", "Hall", {
    parentId: ground.id,
    floor: "1",
    number: "102",
  });
  const item = area(project, "item_slab", { label: "Slab" });
  addScheduleEntry(project, "sched_measure", "Measurements", "measurements", {
    columns: MEASUREMENT_COLUMNS,
  });
  addScheduleEntry(project, "sched_rooms", "Rooms", "spaces", { columns: SPACE_COLUMNS });
  return { project, ground, kitchen, hall, item };
}

afterEach(() => {
  restoreGeometry();
  vi.restoreAllMocks();
  cleanupInspectorTest(mounted);
  mounted = null;
});

describe("Mängdscheman Radens underlag row-space link picker", () => {
  it("links, moves and unlinks with one undo step and live derived updates", () => {
    installAttachedGeometry();
    const { project, kitchen, hall } = openSpaceProject("project_space_link_flow");
    const filler = length(project, "item_filler", { label: "Filler" });
    const itemLayer = project.layers.find((layer) => layer.items.includes(filler))!;
    itemLayer.items = [filler, ...itemLayer.items.filter((item) => item !== filler)];
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    const selectedRow = scheduleRow(mounted, "measurement:item_slab")!;
    selectedRow.focus();
    selectedRow.click();
    expect(q(".tws-underlag-title-row h3")?.textContent).toBe("Slab");

    expect(toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.link"));
    expect(toggle().getAttribute("aria-haspopup")).toBe("true");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(pill(mounted.host, "missing-space").textContent).toBe(
      t("takeoffWorkspace.readiness.missingSpaceCount", { count: 1 }),
    );
    const wrapBefore = view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    wrapBefore.scrollTop = 24;

    toggle().click();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    const menu = q<HTMLElement>(".tws-space-link-menu")!;
    expect(menu.hidden).toBe(false);
    expect(menu.textContent).toContain(t("takeoffWorkspace.inspector.spaceLink.title"));
    expect([...menu.querySelectorAll<HTMLElement>("[data-space-link-space-id]")]).toHaveLength(3);
    expect(unlink()).toBeNull();
    expect(option(kitchen.id)!.getAttribute("aria-current")).toBe("false");
    expect(option(kitchen.id)!.textContent).toContain("Kitchen");
    expect(option(hall.id)!.textContent).toContain("Ground");
    expect(option(hall.id)!.textContent).toContain("Floor 1");
    expect(option(hall.id)!.textContent).toContain("102");

    const rowBefore = scheduleRow(mounted, "measurement:item_slab")!;
    rowBefore.focus();
    const revision = store.revision;
    expect(wrapBefore.scrollTop).toBe(24);
    const mutateSpy = vi.spyOn(store, "mutateIfChanged");
    option(kitchen.id)!.click();
    expect(mutateSpy).toHaveBeenCalledTimes(1);
    mutateSpy.mockRestore();
    expect(store.revision).toBe(revision + 1);
    expect(store.canUndo).toBe(true);
    expect(storedItem()?.spaceId).toBe(kitchen.id);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_slab"]);
    const wrapAfter = view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    expect(wrapAfter).not.toBe(wrapBefore);
    expect(wrapAfter.scrollTop).toBe(24);
    expect(document.activeElement).toBe(scheduleRow(mounted, "measurement:item_slab"));
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.change"));
    expect(q(".tws-underlag-sub")?.textContent).toContain(
      t("takeoffWorkspace.inspector.partSpace", { value: "Kitchen" }),
    );
    expect(pill(mounted.host, "missing-space").textContent).toBe(
      t("takeoffWorkspace.readiness.missingSpaceNone"),
    );
    expect(spaceAreas(store.project!).get(kitchen.id)).toMatchObject({
      source: "measured",
      areaM2: 1,
      measurementCount: 1,
    });
    expect(
      spaceMeasurements(store.project!)
        .get(kitchen.id)
        ?.map((entry) => entry.itemId),
    ).toEqual(["item_slab"]);

    view()
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_rooms"]')!
      .click();
    const roomRow = scheduleRow(mounted, `space:${kitchen.id}`);
    expect(roomRow?.textContent).toContain(formatNumber(1, 2));
    expect(roomRow?.textContent).not.toBe("Kitchen");
    view()
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_measure"]')!
      .click();
    scheduleRow(mounted, "measurement:item_slab")!.click();
    expect(toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.change"));

    toggle().click();
    expect(option(kitchen.id)!.getAttribute("aria-current")).toBe("true");
    expect(option(kitchen.id)!.querySelector(".tws-space-link-current")?.textContent).toBe(
      t("takeoffWorkspace.inspector.spaceLink.current"),
    );
    expect(unlink()).toBeTruthy();
    const moveRevision = store.revision;
    option(hall.id)!.click();
    expect(store.revision).toBe(moveRevision + 1);
    expect(storedItem()?.spaceId).toBe(hall.id);
    expect(spaceAreas(store.project!).get(kitchen.id)?.source).toBe("missing");
    expect(spaceAreas(store.project!).get(hall.id)?.source).toBe("measured");
    store.undo();
    expect(storedItem()?.spaceId).toBe(kitchen.id);
    expect(toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.change"));

    toggle().click();
    const unlinkRevision = store.revision;
    unlink()!.click();
    expect(store.revision).toBe(unlinkRevision + 1);
    expect(storedItem()?.spaceId).toBeUndefined();
    expect(spaceMeasurements(store.project!).get(kitchen.id)).toBeUndefined();
    expect(toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.link"));
    store.undo();
    expect(storedItem()?.spaceId).toBe(kitchen.id);
    store.undo();
    expect(storedItem()?.spaceId).toBeUndefined();
    expect(store.canUndo).toBe(false);
  });

  it("shows an honest empty picker with no spaces and hides the picker on space rows", () => {
    const project = measurementProject("project_space_link_empty");
    area(project, "item_slab", { label: "Slab" });
    addScheduleEntry(project, "sched_empty", "Empty", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.link"));
    toggle().click();
    expect(q(".tws-space-link-empty")?.textContent).toBe(
      t("takeoffWorkspace.inspector.spaceLink.empty"),
    );
    expect(q("[data-space-link-space-id]")).toBeNull();
    expect(unlink()).toBeNull();
    expect(q(".tws-space-link-menu")!.textContent).not.toContain(
      t("takeoffWorkspace.inspector.spaceLink.current"),
    );
    mounted.controller.dispose();
    mounted = null;
    cleanupInspectorTest(null);

    const spaces = spaceProject("project_space_link_space_row");
    const kitchen = room(spaces, "space_kitchen", "Kitchen");
    addScheduleEntry(spaces, "sched_space_rows", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(spaces, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(scheduleRow(mounted, `space:${kitchen.id}`)).toBeTruthy();
    expect(q("[data-space-link-toggle]")).toBeNull();
  });

  it("disables measurement rows with each truthful reason and hides missing/non-measurement rows", () => {
    const expectDisabled = (host: HTMLElement, reasonKey: Parameters<typeof t>[0]) => {
      const button = host.querySelector<HTMLButtonElement>("[data-space-link-toggle]")!;
      expect(button.disabled).toBe(true);
      expect(button.title).toBe(t(reasonKey));
      const describedBy = button.getAttribute("aria-describedby")!;
      expect(describedBy).toBeTruthy();
      expect(host.querySelector(`#${describedBy}`)?.textContent).toBe(t(reasonKey));
      button.click();
      expect(host.querySelector(".tws-space-link-menu")).toBeNull();
    };

    const groupedProject = measurementProject("project_space_link_grouped_ui");
    area(groupedProject, "item_area", { label: "Slab" });
    const groupedSchedule = addScheduleEntry(
      groupedProject,
      "sched_grouped_ui",
      "Grouped",
      "measurements",
      { columns: MEASUREMENT_COLUMNS, rowMode: "grouped", groupBy: "category" },
    );
    const grouped = computeFor(groupedProject, groupedSchedule);
    const groupedHost = directInspector({
      project: groupedProject,
      schedule: groupedSchedule,
      view: grouped.resolved,
      result: grouped.result,
      rowId: "measurement:item_area",
    });
    expectDisabled(groupedHost, "takeoffWorkspace.inspector.spaceLink.reason.grouped");
    groupedHost.remove();

    const lengthProject = measurementProject("project_space_link_non_area_ui");
    length(lengthProject, "item_length", { label: "Length" });
    const lengthSchedule = addScheduleEntry(
      lengthProject,
      "sched_length_ui",
      "Lengths",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const lengthComputed = computeFor(lengthProject, lengthSchedule);
    const lengthHost = directInspector({
      project: lengthProject,
      schedule: lengthSchedule,
      view: lengthComputed.resolved,
      result: lengthComputed.result,
      rowId: "measurement:item_length",
    });
    expectDisabled(lengthHost, "spaces.problem.notArea");
    lengthHost.remove();

    const lockedProject = measurementProject("project_space_link_locked_ui");
    area(lockedProject, "item_locked", { label: "Locked", locked: true });
    const lockedSchedule = addScheduleEntry(
      lockedProject,
      "sched_locked_ui",
      "Locked",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const lockedComputed = computeFor(lockedProject, lockedSchedule);
    const lockedHost = directInspector({
      project: lockedProject,
      schedule: lockedSchedule,
      view: lockedComputed.resolved,
      result: lockedComputed.result,
      rowId: "measurement:item_locked",
    });
    expectDisabled(lockedHost, "spaces.problem.locked");
    lockedHost.remove();

    const hiddenProject = measurementProject("project_space_link_hidden_ui");
    area(hiddenProject, "item_hidden", { label: "Hidden" });
    const hiddenSchedule = addScheduleEntry(
      hiddenProject,
      "sched_hidden_ui",
      "Hidden",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const hiddenComputed = computeFor(hiddenProject, hiddenSchedule);
    storedItem("item_hidden", hiddenProject)!.visible = false;
    const hiddenHost = directInspector({
      project: hiddenProject,
      schedule: hiddenSchedule,
      view: hiddenComputed.resolved,
      result: hiddenComputed.result,
      rowId: "measurement:item_hidden",
    });
    expectDisabled(hiddenHost, "takeoffWorkspace.inspector.spaceLink.reason.hidden");
    hiddenHost.remove();

    const otherProject = measurementProject("project_space_link_other_ui");
    area(otherProject, "item_area", { label: "Slab" });
    const otherSchedule = addScheduleEntry(
      otherProject,
      "sched_other_ui",
      "Other",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const otherComputed = computeFor(otherProject, otherSchedule);
    const badResult = {
      ...otherComputed.result,
      rows: [
        ...otherComputed.result.rows,
        { ...otherComputed.result.rows[0], rowId: "measurement:bad", entityId: "   " },
      ],
    };
    const otherHost = directInspector({
      project: otherProject,
      schedule: otherSchedule,
      view: otherComputed.resolved,
      result: badResult,
      rowId: "measurement:bad",
    });
    expectDisabled(otherHost, "takeoffWorkspace.inspector.spaceLink.reason.other");
    otherHost.remove();

    const drawingProject = measurementProject("project_space_link_drawing_ui");
    const drawLayer = layersForKind(drawingProject, "draw")[0];
    area(
      drawingProject,
      "item_rect",
      {
        kind: "rect",
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ],
      },
      drawLayer.id,
    );
    const drawingSchedule = addScheduleEntry(
      drawingProject,
      "sched_drawing_ui",
      "Drawing",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const drawingComputed = computeFor(drawingProject, drawingSchedule);
    const drawingHost = directInspector({
      project: drawingProject,
      schedule: drawingSchedule,
      view: drawingComputed.resolved,
      result: drawingComputed.result,
      rowId: "measurement:item_rect",
    });
    expect(drawingHost.querySelector("[data-space-link-toggle]")).toBeNull();
    drawingHost.remove();

    const missingProject = measurementProject("project_space_link_missing_ui");
    area(missingProject, "item_gone", { label: "Gone" });
    const missingSchedule = addScheduleEntry(
      missingProject,
      "sched_missing_ui",
      "Missing",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const missingComputed = computeFor(missingProject, missingSchedule);
    removeItem(missingProject, measureLayerId(missingProject), "item_gone");
    const missingHost = directInspector({
      project: missingProject,
      schedule: missingSchedule,
      view: missingComputed.resolved,
      result: missingComputed.result,
      rowId: "measurement:item_gone",
    });
    expect(missingHost.querySelector("[data-space-link-toggle]")).toBeNull();
    missingHost.remove();
  });

  it("disables the picker with the view-only reason and refuses mutations in read-only mode", () => {
    const { project, kitchen } = openSpaceProject("project_space_link_view_only");
    area(project, "item_second", { label: "Second slab" });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    store.setReadOnly(true);
    const note = tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(toggle().disabled).toBe(true);
    expect(toggle().title).toBe(t("viewOnly.disabled"));
    expect(toggle().getAttribute("aria-describedby")).toBe(note.id);
    const before = snapshot();
    toggle().click();
    expect(q(".tws-space-link-menu")).toBeNull();
    expect(toasts()).toHaveLength(0);

    const second = scheduleRow(mounted, "measurement:item_second")!;
    second.focus();
    second.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_second"]);
    expect(document.activeElement).toBe(second);
    expect(toggle().disabled).toBe(true);
    expect(toasts()).toHaveLength(0);

    expect(
      runTakeoffRowSpaceLink({
        scheduleId: "sched_measure",
        rowId: "measurement:item_second",
        targetSpaceId: kitchen.id,
      }),
    ).toBe(false);
    expect(toasts()).toHaveLength(0);
    expect(snapshot()).toEqual(before);
  });

  it("manages focus, Escape, outside clicks, selection changes and store re-renders", () => {
    installAttachedGeometry();
    const project = measurementProject("project_space_link_keyboard");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const hall = room(project, "space_hall", "Hall");
    area(project, "item_a", { label: "Item A" });
    area(project, "item_b", { label: "Item B" });
    addScheduleEntry(project, "sched_keyboard", "Keyboard", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    const firstToggle = toggle();
    firstToggle.focus();
    firstToggle.click();
    const menu = q<HTMLElement>(".tws-space-link-menu")!;
    expect(menu.hidden).toBe(false);
    expect(document.activeElement).toBe(option(kitchen.id));
    expect(key(option(kitchen.id)!, "ArrowDown").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(option(hall.id));
    expect(key(option(hall.id)!, "ArrowUp").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(option(kitchen.id));
    expect(key(option(kitchen.id)!, "Escape").defaultPrevented).toBe(true);
    expect(menu.hidden).toBe(true);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle());

    toggle().click();
    expect(q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(false);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(true);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");

    const wrap = view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    wrap.scrollTop = 36;
    toggle().click();
    const secondRow = scheduleRow(mounted, "measurement:item_b")!;
    secondRow.focus();
    secondRow.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(q(".tws-underlag-title-row h3")?.textContent).toBe("Item B");
    expect(q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(wrap.scrollTop).toBe(36);
    expect(document.activeElement).toBe(secondRow);

    toggle().click();
    const firstRow = scheduleRow(mounted, "measurement:item_a")!;
    firstRow.focus();
    expect(key(firstRow, "Enter").defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_a"]);
    expect(q(".tws-underlag-title-row h3")?.textContent).toBe("Item A");
    expect(q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(wrap.scrollTop).toBe(36);
    expect(document.activeElement).toBe(firstRow);

    toggle().click();
    secondRow.focus();
    expect(key(secondRow, " ").defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(document.activeElement).toBe(secondRow);

    toggle().click();
    expect(q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(false);
    store.mutate((current) => {
      const item = current.layers
        .flatMap((layer) => layer.items)
        .find((entry) => entry.id === "item_b");
      item!.label = "Item B renamed";
    }, "change");
    expect(q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(q(".tws-underlag-title-row h3")?.textContent).toBe("Item B renamed");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);

    toggle().click();
    expect(q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(false);
    inspectorQuery<HTMLButtonElement>(mounted, '[data-underlag-action="reveal"]')!.click();
    expect(mounted.host.hidden).toBe(true);
    expect(q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
  });

  it("refuses stale targets and silences same-space or not-linked no-ops without empty undo steps", () => {
    const project = measurementProject("project_space_link_stale");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_slab", { label: "Slab" });
    addScheduleEntry(project, "sched_stale_ui", "Stale", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    toggle().click();
    store.project!.spaces = store.project!.spaces.filter((space) => space.id !== kitchen.id);
    const revision = store.revision;
    option(kitchen.id)!.click();
    expect(store.revision).toBe(revision);
    expect(store.canUndo).toBe(false);
    expect(storedItem()?.spaceId).toBeUndefined();
    expect(lastToast()?.textContent).toContain(t("spaces.problem.spaceNotFound"));
    expect(lastToast()?.classList.contains("toast-warning")).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_slab"]);
    mounted.controller.dispose();
    mounted = null;
    cleanupInspectorTest(null);

    const locked = openSpaceProject("project_space_link_stale_locked");
    store.setProject(locked.project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    toggle().click();
    storedItem("item_slab", store.project!)!.locked = true;
    const lockedRevision = store.revision;
    option(locked.kitchen.id)!.click();
    expect(store.revision).toBe(lockedRevision);
    expect(store.canUndo).toBe(false);
    expect(storedItem()?.spaceId).toBeUndefined();
    expect(lastToast()?.textContent).toContain(t("spaces.problem.locked"));
    mounted.controller.dispose();
    mounted = null;
    cleanupInspectorTest(null);

    const same = openSpaceProject("project_space_link_same_noop");
    store.setProject(same.project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    toggle().click();
    storedItem("item_slab", store.project!)!.spaceId = same.kitchen.id;
    const sameRevision = store.revision;
    const toastCount = toasts().length;
    option(same.kitchen.id)!.click();
    expect(store.revision).toBe(sameRevision);
    expect(store.canUndo).toBe(false);
    expect(storedItem()?.spaceId).toBe(same.kitchen.id);
    expect(toasts()).toHaveLength(toastCount);
    mounted.controller.dispose();
    mounted = null;
    cleanupInspectorTest(null);

    const notLinked = openSpaceProject("project_space_link_unlink_noop");
    storedItem("item_slab", notLinked.project)!.spaceId = notLinked.kitchen.id;
    store.setProject(notLinked.project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    toggle().click();
    delete storedItem("item_slab", store.project!)!.spaceId;
    const unlinkRevision = store.revision;
    const unlinkToastCount = toasts().length;
    unlink()!.click();
    expect(store.revision).toBe(unlinkRevision);
    expect(store.canUndo).toBe(false);
    expect(storedItem()?.spaceId).toBeUndefined();
    expect(toasts()).toHaveLength(unlinkToastCount);
  });

  it("keeps the existing Utrymmen selection link/unlink flow unchanged", () => {
    const project = measurementProject("project_space_link_register_regression");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const item = area(project, "item_slab", { label: "Slab" });
    store.setProject(project, null);
    const layerId = measureLayerId(store.project!);
    store.setSelection({ layerId, itemId: item.id });
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    const link = mounted.host.querySelector<HTMLButtonElement>(
      `button[aria-label="${t("spaces.linkAria", { name: "Kitchen" })}"]`,
    )!;
    expect(link.disabled).toBe(false);
    const revision = store.revision;
    link.click();
    expect(store.revision).toBe(revision + 1);
    expect(storedItem()?.spaceId).toBe(kitchen.id);
    const unlinkButton = mounted.host.querySelector<HTMLButtonElement>(
      `button[aria-label="${t("spaces.unlinkAria", { name: "Kitchen" })}"]`,
    )!;
    unlinkButton.click();
    expect(storedItem()?.spaceId).toBeUndefined();
    store.undo();
    expect(storedItem()?.spaceId).toBe(kitchen.id);
    expect(inspectorElement(mounted)).toBeTruthy();
  });
});
