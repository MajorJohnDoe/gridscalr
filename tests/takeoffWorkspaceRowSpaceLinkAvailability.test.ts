// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { runTakeoffRowSpaceLink } from "../src/features/takeoffWorkspace/controllerSpaceLink";
import { t } from "../src/i18n";
import { layersForKind, removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import {
  MEASUREMENT_COLUMNS,
  SPACE_COLUMNS,
  directInspector,
  measurementProject,
  scheduleRow,
  spaceProject,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  length,
  measureLayerId,
  room,
  snapshot,
  toasts,
  tws,
} from "./helpers/takeoffWorkspace";
import { computeFor } from "./helpers/takeoffWorkspaceRowUnderlag";
import { createSpaceLinkHarness, openSpaceProject } from "./helpers/takeoffWorkspaceRowSpaceLink";

const h = createSpaceLinkHarness();

afterEach(() => {
  h.reset();
});

describe("Mängdscheman Radens underlag row-space link picker availability", () => {
  it("shows an honest empty picker with no spaces and hides the picker on space rows", () => {
    const project = measurementProject("project_space_link_empty");
    area(project, "item_slab", { label: "Slab" });
    addScheduleEntry(project, "sched_empty", "Empty", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(h.toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.link"));
    h.toggle().click();
    expect(h.q(".tws-space-link-empty")?.textContent).toBe(
      t("takeoffWorkspace.inspector.spaceLink.empty"),
    );
    expect(h.q("[data-space-link-space-id]")).toBeNull();
    expect(h.unlink()).toBeNull();
    expect(h.q(".tws-space-link-menu")!.textContent).not.toContain(
      t("takeoffWorkspace.inspector.spaceLink.current"),
    );
    h.dispose();

    const spaces = spaceProject("project_space_link_space_row");
    const kitchen = room(spaces, "space_kitchen", "Kitchen");
    addScheduleEntry(spaces, "sched_space_rows", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(spaces, null);
    const mounted = h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(scheduleRow(mounted, `space:${kitchen.id}`)).toBeTruthy();
    expect(h.q("[data-space-link-toggle]")).toBeNull();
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
    h.storedItem("item_hidden", hiddenProject)!.visible = false;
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
    const mounted = h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    store.setReadOnly(true);
    const note = tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(h.toggle().disabled).toBe(true);
    expect(h.toggle().title).toBe(t("viewOnly.disabled"));
    expect(h.toggle().getAttribute("aria-describedby")).toBe(note.id);
    const before = snapshot();
    h.toggle().click();
    expect(h.q(".tws-space-link-menu")).toBeNull();
    expect(toasts()).toHaveLength(0);

    const second = scheduleRow(mounted, "measurement:item_second")!;
    second.focus();
    second.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_second"]);
    expect(document.activeElement).toBe(second);
    expect(h.toggle().disabled).toBe(true);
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
});
