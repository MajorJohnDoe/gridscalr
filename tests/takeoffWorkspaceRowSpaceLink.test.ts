import { describe, expect, it } from "vitest";
import {
  takeoffRowSpaceLinkEligibility,
  takeoffWorkspaceRowUnderlag,
} from "../src/features/takeoffWorkspace";
import { addLayer, layersForKind, removeItem } from "../src/model/layers";
import type { Project, ScheduleDefinition } from "../src/model/types";
import { pageIdFor } from "./helpers/pages";
import { area, length, measureLayerId, readinessProject, room } from "./helpers/takeoffWorkspace";
import {
  computeFor,
  measurementSchedule,
  spacesSchedule,
} from "./helpers/takeoffWorkspaceRowUnderlag";

function resultFor(project: Project, schedule: ScheduleDefinition) {
  return computeFor(project, schedule).result;
}
function check(project: Project, schedule: ScheduleDefinition, rowId: string) {
  return takeoffRowSpaceLinkEligibility({
    project,
    schedule,
    result: resultFor(project, schedule),
    rowId,
  });
}
const blocked = (reason: string) => ({
  eligible: false,
  reason,
  ref: null,
  pageId: null,
  spaceId: null,
});

describe("takeoff workspace row-space link eligibility", () => {
  it("accepts one visible unlocked area row with stable ref and current spaceId", () => {
    const project = readinessProject("project_link_eligible");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_area", { label: "Slab", spaceId: kitchen.id });
    const schedule = measurementSchedule(project, "sched_link");
    const result = resultFor(project, schedule);
    const before = JSON.stringify(project);
    const eligibility = check(project, schedule, "measurement:item_area");
    expect(eligibility).toEqual({
      eligible: true,
      reason: null,
      ref: { layerId: measureLayerId(project), itemId: "item_area" },
      pageId: pageIdFor(1),
      spaceId: kitchen.id,
    });
    expect(
      takeoffWorkspaceRowUnderlag({ project, schedule, result, rowId: "measurement:item_area" })!
        .link,
    ).toEqual(eligibility);
    expect(JSON.stringify(project)).toBe(before);
    const unlinked = readinessProject("project_link_unlinked");
    area(unlinked, "item_area", { label: "Slab" });
    expect(
      check(unlinked, measurementSchedule(unlinked, "sched_unlinked"), "measurement:item_area"),
    ).toMatchObject({ eligible: true, spaceId: null });
  });

  it("marks grouped and space-source rows ineligible", () => {
    const project = readinessProject("project_link_grouped");
    area(project, "item_area", { label: "Slab" });
    const grouped = measurementSchedule(project, "sched_grouped", {
      rowMode: "grouped",
      groupBy: "category",
    });
    expect(resultFor(project, grouped).rowMode).toBe("grouped");
    expect(check(project, grouped, "measurement:item_area")).toEqual(blocked("grouped"));
    const spaces = readinessProject("project_link_space");
    const kitchen = room(spaces, "space_kitchen", "Kitchen");
    const spaceSchedule = spacesSchedule(spaces, "sched_rooms");
    expect(check(spaces, spaceSchedule, `space:${kitchen.id}`)).toEqual(blocked("nonMeasurement"));
  });

  it("distinguishes drawing, non-area, locked and hidden rows", () => {
    const drawing = readinessProject("project_link_drawing");
    const drawLayer = layersForKind(drawing, "draw")[0];
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ];
    area(drawing, "item_rect", { kind: "rect", points }, drawLayer.id);
    const drawingSchedule = measurementSchedule(drawing, "sched_draw");
    expect(check(drawing, drawingSchedule, "measurement:item_rect")).toMatchObject({
      eligible: false,
      reason: "nonMeasurement",
      ref: { layerId: drawLayer.id, itemId: "item_rect" },
    });
    const lengthProject = readinessProject("project_link_length");
    length(lengthProject, "item_length", { label: "Length" });
    expect(
      check(
        lengthProject,
        measurementSchedule(lengthProject, "sched_lengths"),
        "measurement:item_length",
      ),
    ).toMatchObject({ eligible: false, reason: "nonArea", ref: { itemId: "item_length" } });
    const locked = readinessProject("project_link_locked");
    area(locked, "item_locked", { label: "Locked", locked: true });
    expect(
      check(locked, measurementSchedule(locked, "sched_locked"), "measurement:item_locked"),
    ).toMatchObject({ eligible: false, reason: "locked", ref: { itemId: "item_locked" } });
    const hidden = readinessProject("project_link_hidden");
    const parent = addLayer(hidden, "measure");
    const child = addLayer(hidden, "measure");
    child.parentId = parent.id;
    area(hidden, "item_hidden_parent", { label: "Hidden by parent" }, child.id);
    const hiddenSchedule = measurementSchedule(hidden, "sched_hidden");
    const hiddenResult = resultFor(hidden, hiddenSchedule);
    parent.visible = false;
    expect(
      takeoffRowSpaceLinkEligibility({
        project: hidden,
        schedule: hiddenSchedule,
        result: hiddenResult,
        rowId: "measurement:item_hidden_parent",
      }),
    ).toMatchObject({
      eligible: false,
      reason: "hidden",
      ref: { layerId: child.id, itemId: "item_hidden_parent" },
    });
  });

  it("returns missing for deleted rows and other for malformed input", () => {
    const project = readinessProject("project_link_missing");
    const layerId = measureLayerId(project);
    area(project, "item_gone", { label: "Gone" });
    const schedule = measurementSchedule(project, "sched_gone");
    const result = resultFor(project, schedule);
    removeItem(project, layerId, "item_gone");
    expect(
      takeoffRowSpaceLinkEligibility({ project, schedule, result, rowId: "measurement:item_gone" }),
    ).toMatchObject({ eligible: false, reason: "missing", ref: null, pageId: pageIdFor(1) });
    expect(takeoffRowSpaceLinkEligibility({ project, schedule, result, rowId: "   " })).toEqual(
      blocked("other"),
    );
    expect(
      takeoffRowSpaceLinkEligibility({
        project,
        schedule,
        result: null,
        rowId: "measurement:item_gone",
      }),
    ).toEqual(blocked("other"));
  });
});
