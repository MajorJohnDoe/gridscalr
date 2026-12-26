import { describe, expect, it } from "vitest";
import {
  applyTakeoffRowSpaceLink,
  applyTakeoffRowSpaceLinkPlan,
  planTakeoffRowSpaceLink,
  takeoffRowSpaceLinkControl,
  takeoffRowSpaceLinkOptions,
} from "../src/features/takeoffWorkspace";
import type { TakeoffRowSpaceLinkResolution } from "../src/features/takeoffWorkspace";
import { spaceAreas, spaceMeasurements } from "../src/features/spaces";
import { addLayer, removeItem } from "../src/model/layers";
import type { Project, ScheduleDefinition } from "../src/model/types";
import { area, length, measureLayerId, readinessProject, room } from "./helpers/takeoffWorkspace";
import { computeFor, measurementSchedule } from "./helpers/takeoffWorkspaceRowUnderlag";

function setup() {
  const project = readinessProject("project_space_link_model");
  const ground = room(project, "space_ground", "Ground", { kind: "building" });
  const kitchen = room(project, "space_kitchen", "Kitchen", { parentId: ground.id });
  const hall = room(project, "space_hall", "Hall", {
    parentId: ground.id,
    floor: "1",
    number: "102",
  });
  const item = area(project, "item_area", { label: "Slab" });
  const schedule = measurementSchedule(project, "sched_link");
  return { project, ground, kitchen, hall, item, schedule };
}

function storedItem(project: Project, id = "item_area") {
  return project.layers.flatMap((layer) => layer.items).find((item) => item.id === id) ?? null;
}

function linkInput(
  schedule: ScheduleDefinition,
  targetSpaceId: unknown,
  rowId = "measurement:item_area",
) {
  return {
    scheduleId: schedule.id,
    rowId,
    targetSpaceId,
  };
}

describe("takeoff workspace row-space-link controls and options", () => {
  it("shows the picker only for measurement rows with an eligible action or a truthful reason", () => {
    const linked: TakeoffRowSpaceLinkResolution = {
      eligible: true,
      reason: null,
      ref: { layerId: "layer", itemId: "item" },
      pageId: "page",
      spaceId: "space_kitchen",
    };
    expect(takeoffRowSpaceLinkControl("measurements", linked)).toEqual({
      visible: true,
      enabled: true,
      spaceId: "space_kitchen",
      action: "change",
    });
    expect(takeoffRowSpaceLinkControl("measurements", { ...linked, spaceId: null })).toEqual({
      visible: true,
      enabled: true,
      spaceId: null,
      action: "link",
    });
    expect(takeoffRowSpaceLinkControl("spaces", linked)).toEqual({
      visible: false,
      reason: null,
    });
    for (const reason of ["grouped", "nonArea", "locked", "hidden", "other"] as const) {
      expect(
        takeoffRowSpaceLinkControl("measurements", {
          eligible: false,
          reason,
          ref: null,
          pageId: null,
          spaceId: null,
        }),
      ).toEqual({ visible: true, enabled: false, reason });
    }
    for (const reason of ["nonMeasurement", "missing"] as const) {
      expect(
        takeoffRowSpaceLinkControl("measurements", {
          eligible: false,
          reason,
          ref: null,
          pageId: null,
          spaceId: null,
        }),
      ).toEqual({ visible: false, reason });
    }
  });

  it("lists unique spaces in tree order with hierarchy, floor and current marker", () => {
    const { project, ground, kitchen, hall } = setup();
    const options = takeoffRowSpaceLinkOptions(project, hall.id);
    expect(options.map((option) => option.spaceId)).toEqual([ground.id, kitchen.id, hall.id]);
    expect(options[0]).toMatchObject({ name: "Ground", path: [], current: false });
    expect(options[1]).toMatchObject({ name: "Kitchen", path: ["Ground"], current: false });
    expect(options[2]).toMatchObject({
      name: "Hall",
      number: "102",
      floor: "1",
      path: ["Ground"],
      current: true,
    });
    expect(takeoffRowSpaceLinkOptions(project, null).every((option) => !option.current)).toBe(true);
    expect(takeoffRowSpaceLinkOptions(null, null)).toEqual([]);
  });
});

describe("takeoff workspace row-space-link plans and revalidation", () => {
  it("plans and applies link, move and unlink using stable IDs", () => {
    const { project, kitchen, hall, schedule } = setup();
    const layerId = measureLayerId(project);
    const input = linkInput(schedule, kitchen.id);
    const before = JSON.stringify(project);
    const plan = planTakeoffRowSpaceLink({ project, ...input });
    expect(plan).toEqual({
      kind: "link",
      ref: { layerId, itemId: "item_area" },
      pageId: project.pages[0].id,
      spaceId: kitchen.id,
      spaceName: "Kitchen",
      previousSpaceId: null,
    });
    expect(JSON.stringify(project)).toBe(before);

    const linked = applyTakeoffRowSpaceLink(project, input);
    expect(linked.applied).toBe(true);
    expect(storedItem(project)?.spaceId).toBe(kitchen.id);
    expect(
      spaceMeasurements(project)
        .get(kitchen.id)
        ?.map((entry) => entry.itemId),
    ).toEqual(["item_area"]);
    expect(spaceAreas(project).get(kitchen.id)?.measurementCount).toBe(1);

    const moved = applyTakeoffRowSpaceLink(project, linkInput(schedule, hall.id));
    expect(moved.applied).toBe(true);
    expect(moved.plan).toMatchObject({
      kind: "link",
      spaceId: hall.id,
      previousSpaceId: kitchen.id,
    });
    expect(storedItem(project)?.spaceId).toBe(hall.id);
    expect(spaceMeasurements(project).get(kitchen.id)).toBeUndefined();
    expect(
      spaceMeasurements(project)
        .get(hall.id)
        ?.map((entry) => entry.itemId),
    ).toEqual(["item_area"]);

    const unlinked = applyTakeoffRowSpaceLink(project, linkInput(schedule, null));
    expect(unlinked.applied).toBe(true);
    expect(unlinked.plan).toMatchObject({
      kind: "unlink",
      previousSpaceId: hall.id,
    });
    expect(storedItem(project)?.spaceId).toBeUndefined();

    const secondUnlink = applyTakeoffRowSpaceLink(project, linkInput(schedule, null));
    expect(secondUnlink).toEqual({
      plan: {
        kind: "noop",
        reason: "notLinked",
        ref: { layerId, itemId: "item_area" },
        pageId: project.pages[0].id,
        spaceId: null,
      },
      applied: false,
    });

    linkInput(schedule, hall.id);
    applyTakeoffRowSpaceLink(project, linkInput(schedule, hall.id));
    const afterLink = JSON.stringify(project);
    const same = applyTakeoffRowSpaceLink(project, linkInput(schedule, hall.id));
    expect(same.plan).toMatchObject({ kind: "noop", reason: "sameSpace" });
    expect(same.applied).toBe(false);
    expect(JSON.stringify(project)).toBe(afterLink);
  });

  it("refuses locked, hidden, non-area, grouped, missing and invalid targets without mutating", () => {
    const { project, kitchen, schedule } = setup();
    const input = linkInput(schedule, kitchen.id);

    const groupedSchedule: ScheduleDefinition = {
      ...schedule,
      rowMode: "grouped",
      groupBy: "category",
    };
    const grouped = planTakeoffRowSpaceLink({
      project,
      schedule: groupedSchedule,
      rowId: "measurement:item_area",
      targetSpaceId: kitchen.id,
    });
    expect(grouped).toMatchObject({ kind: "refused", reason: "grouped" });

    const missingSpace = planTakeoffRowSpaceLink({
      project,
      ...linkInput(schedule, "space_gone"),
    });
    expect(missingSpace).toMatchObject({ kind: "refused", reason: "spaceNotFound" });
    expect(planTakeoffRowSpaceLink({ project, ...linkInput(schedule, " ") })).toMatchObject({
      kind: "refused",
      reason: "invalidTarget",
    });
    expect(
      planTakeoffRowSpaceLink({
        project,
        scheduleId: "sched_missing",
        rowId: "measurement:item_area",
        targetSpaceId: kitchen.id,
      }),
    ).toMatchObject({ kind: "refused", reason: "scheduleMissing" });
    expect(
      planTakeoffRowSpaceLink({
        project: null,
        ...input,
      }),
    ).toMatchObject({ kind: "refused", reason: "scheduleMissing" });

    const locked = planTakeoffRowSpaceLink({ project, ...input });
    expect(locked.kind).toBe("link");
    storedItem(project)!.locked = true;
    const lockedBefore = JSON.stringify(project);
    expect(applyTakeoffRowSpaceLink(project, input)).toMatchObject({
      applied: false,
      plan: { kind: "refused", reason: "locked" },
    });
    expect(JSON.stringify(project)).toBe(lockedBefore);
    storedItem(project)!.locked = false;

    const visibleResult = computeFor(project, schedule).result;
    storedItem(project)!.visible = false;
    const hiddenBefore = JSON.stringify(project);
    expect(applyTakeoffRowSpaceLink(project, { ...input, result: visibleResult })).toMatchObject({
      applied: false,
      plan: { kind: "refused", reason: "hidden" },
    });
    expect(JSON.stringify(project)).toBe(hiddenBefore);
    storedItem(project)!.visible = true;

    const hiddenLayer = addLayer(project, "measure");
    const child = addLayer(project, "measure");
    child.parentId = hiddenLayer.id;
    area(project, "item_child", { label: "Child" }, child.id);
    const childResult = computeFor(project, schedule).result;
    hiddenLayer.visible = false;
    expect(
      applyTakeoffRowSpaceLink(project, {
        ...linkInput(schedule, kitchen.id, "measurement:item_child"),
        result: childResult,
      }),
    ).toMatchObject({
      applied: false,
      plan: { kind: "refused", reason: "hidden" },
    });
    hiddenLayer.visible = true;

    const layerBefore = JSON.stringify(project);
    length(project, "item_length", { label: "Length" });
    const lengthBefore = JSON.stringify(project);
    expect(
      applyTakeoffRowSpaceLink(project, linkInput(schedule, kitchen.id, "measurement:item_length")),
    ).toMatchObject({
      applied: false,
      plan: { kind: "refused", reason: "nonArea" },
    });
    expect(JSON.stringify(project)).toBe(lengthBefore);
    expect(layerBefore).not.toBe(lengthBefore);

    removeItem(project, measureLayerId(project), "item_area");
    const removeBefore = JSON.stringify(project);
    expect(applyTakeoffRowSpaceLink(project, input)).toMatchObject({
      applied: false,
      plan: { kind: "refused", reason: "missing" },
    });
    expect(JSON.stringify(project)).toBe(removeBefore);
  });

  it("applies a direct plan only through the spaces rules and keeps the project unchanged on refusal", () => {
    const { project, kitchen, schedule } = setup();
    const plan = planTakeoffRowSpaceLink({ project, ...linkInput(schedule, kitchen.id) });
    expect(plan.kind).toBe("link");
    if (plan.kind !== "link") throw new Error("expected link plan");
    project.spaces = project.spaces.filter((space) => space.id !== kitchen.id);
    const before = JSON.stringify(project);
    expect(applyTakeoffRowSpaceLinkPlan(project, plan)).toBe(false);
    expect(JSON.stringify(project)).toBe(before);
  });
});
