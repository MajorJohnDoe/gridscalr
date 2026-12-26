import { describe, expect, it } from "vitest";
import { takeoffWorkspaceRowUnderlag } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { removeItem } from "../src/model/layers";
import { pageIdFor } from "./helpers/pages";
import { area, length, measureLayerId, readinessProject, room } from "./helpers/takeoffWorkspace";
import {
  computeFor,
  deriveUnderlag,
  measurementSchedule,
} from "./helpers/takeoffWorkspaceRowUnderlag";

describe("takeoff workspace row underlag — measurement rows", () => {
  it("derives identity, basics, included item, navigation, eligibility and no mutation", () => {
    const project = readinessProject("project_underlag_measure");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_slab", {
      label: "Slab",
      categoryId: floor.id,
      room: "Office",
      spaceId: kitchen.id,
    });
    const schedule = measurementSchedule(project, "sched_m");
    const before = JSON.stringify(project);
    const { resolved, result } = computeFor(project, schedule);
    const value = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      view: resolved,
      result,
      rowId: "measurement:item_slab",
    })!;
    const layerId = measureLayerId(project);
    expect(value).toMatchObject({
      source: "measurements",
      identity: {
        entityId: "item_slab",
        inResult: true,
        resolution: "resolved",
        measurement: { itemId: "item_slab", layerId, pageId: pageIdFor(1), live: true },
        space: null,
      },
      basics: {
        title: "Slab",
        layerId,
        categoryName: floor.name,
        room: "Office",
        linkedSpaceId: kitchen.id,
        linkedSpaceName: "Kitchen",
        itemKind: "area",
        unit: "m2",
        value: 1,
      },
      included: [
        { kind: "measurement", ref: { layerId, itemId: "item_slab" }, label: "Slab", value: 1 },
      ],
      excluded: { row: [], schedule: [] },
      notices: [],
      spaceArea: null,
      grouping: { field: null, grouped: false, path: [], label: null },
      navigation: {
        reveal: { kind: "item", pageId: pageIdFor(1), layerId, itemId: "item_slab", live: true },
        properties: { pageId: pageIdFor(1), layerId, itemId: "item_slab", live: true },
        space: null,
      },
      link: {
        eligible: true,
        reason: null,
        ref: { layerId, itemId: "item_slab" },
        spaceId: kitchen.id,
      },
    });
    expect(value.basics.fields).toContainEqual(
      expect.objectContaining({ field: "label", label: t("schedules.field.label"), text: "Slab" }),
    );
    expect(JSON.stringify(project)).toBe(before);
    expect(deriveUnderlag(project, schedule, "measurement:item_slab")).toEqual(value);
  });

  it("includes locked rows but marks link eligibility locked", () => {
    const project = readinessProject("project_underlag_locked");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_locked", { label: "Locked slab", locked: true, spaceId: kitchen.id });
    const schedule = measurementSchedule(project, "sched_locked");
    const value = deriveUnderlag(project, schedule, "measurement:item_locked")!;
    expect(value.included[0].label).toBe("Locked slab");
    expect(value.notices).toEqual([]);
    expect(value.link).toMatchObject({ eligible: false, reason: "locked", spaceId: kitchen.id });
  });

  it("handles stale/dangling item ids safely", () => {
    const project = readinessProject("project_underlag_stale");
    const layerId = measureLayerId(project);
    area(project, "item_gone", { label: "Gone slab" });
    const schedule = measurementSchedule(project, "sched_stale");
    const { resolved, result } = computeFor(project, schedule);
    removeItem(project, layerId, "item_gone");
    const stale = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      view: resolved,
      result,
      rowId: "measurement:item_gone",
    })!;
    expect(stale).toMatchObject({
      identity: { resolution: "stale", measurement: { itemId: "item_gone", layerId, live: false } },
      included: [],
      notices: [{ code: "staleSource", severity: "warning" }],
      navigation: {
        reveal: { kind: "item", layerId, itemId: "item_gone", live: false },
        space: null,
      },
      link: { eligible: false, reason: "missing", ref: null },
    });
    const detached = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      rowId: "measurement:item_gone",
    })!;
    expect(detached).toMatchObject({
      identity: {
        inResult: false,
        resolution: "stale",
        measurement: { layerId: null, live: false },
      },
      included: [],
      notices: [{ code: "staleSource" }],
      navigation: { reveal: null, properties: null },
    });
    expect(takeoffWorkspaceRowUnderlag({ project, schedule, rowId: "  " })).toBeNull();
    expect(() =>
      takeoffWorkspaceRowUnderlag({ project, schedule, rowId: "unknown-row" }),
    ).not.toThrow();
  });

  it("classifies schedule trace exclusions at schedule scope", () => {
    const project = readinessProject("project_underlag_trace");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    area(project, "item_selected", { label: "Selected slab", categoryId: floor.id });
    area(project, "item_hidden", { label: "Hidden slab", categoryId: floor.id, visible: false });
    area(project, "item_excluded", {
      label: "Excluded slab",
      categoryId: floor.id,
      excludedFromTakeoff: true,
    });
    area(project, "item_wall", { label: "Wall slab", categoryId: wall.id });
    const schedule = measurementSchedule(project, "sched_trace");
    const { resolved, result } = computeFor(project, schedule, {
      filters: { categoryId: floor.id },
      search: "Selected",
    });
    const value = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      view: resolved,
      result,
      rowId: "measurement:item_selected",
    })!;
    expect(result.rows.map((row) => row.entityId)).toEqual(["item_selected"]);
    expect(value.excluded.row).toEqual([]);
    expect(value.excluded.schedule.map((group) => group.reason)).toEqual([
      "hidden",
      "excluded",
      "filtered",
    ]);
    expect(value.excluded.schedule[0]).toMatchObject({
      scope: "schedule",
      entityIds: ["item_hidden"],
      count: 1,
      refs: [{ layerId: measureLayerId(project), itemId: "item_hidden" }],
    });
  });

  it("warns on missing scale and missing/dangling space", () => {
    const project = readinessProject("project_underlag_notices");
    area(project, "item_unscaled", { label: "Unscaled slab", scale: null, spaceId: "space_gone" });
    const schedule = measurementSchedule(project, "sched_notices");
    const value = deriveUnderlag(project, schedule, "measurement:item_unscaled")!;
    const itemRef = { layerId: measureLayerId(project), itemId: "item_unscaled" };
    expect(value.included).toHaveLength(1);
    expect(value.basics.linkedSpaceId).toBeNull();
    expect(value.notices).toEqual([
      { code: "missingSpace", severity: "warning", itemRef, spaceId: "space_gone" },
      { code: "missingScale", severity: "warning", itemRef },
    ]);
    const other = readinessProject("project_underlag_no_notice");
    length(other, "item_length", { label: "Length" });
    const otherSchedule = measurementSchedule(other, "sched_other");
    expect(deriveUnderlag(other, otherSchedule, "measurement:item_length")!.notices).toEqual([]);
    const absent = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      result: computeFor(project, schedule, { search: "no match" }).result,
      rowId: "measurement:item_unscaled",
    })!;
    expect(absent.identity).toMatchObject({ inResult: false, resolution: "resolved" });
    expect(absent.included).toHaveLength(1);
    expect(absent.notices.map((notice) => notice.code)).toEqual([
      "rowNotInResult",
      "missingSpace",
      "missingScale",
    ]);
  });

  it("uses the view grouping overlay and result group path", () => {
    const project = readinessProject("project_underlag_group");
    area(project, "item_room", { label: "Room slab", room: "Office" });
    const schedule = measurementSchedule(project, "sched_group", { groupBy: "category" });
    const grouped = deriveUnderlag(project, schedule, "measurement:item_room", {
      groupBy: "room",
    })!;
    expect(grouped.grouping).toEqual({
      field: "room",
      fieldLabel: t("schedules.field.room"),
      invalid: false,
      grouped: true,
      path: ["Office"],
      label: "Office",
    });
    const ungrouped = deriveUnderlag(project, schedule, "measurement:item_room", {
      groupBy: null,
    })!;
    expect(ungrouped.grouping).toEqual({
      field: null,
      fieldLabel: null,
      invalid: false,
      grouped: false,
      path: [],
      label: null,
    });
    const fallback = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      view: { groupBy: "room" },
      rowId: "measurement:item_room",
    })!;
    expect(fallback.grouping).toMatchObject({ field: "room", label: "Office" });
  });
});
