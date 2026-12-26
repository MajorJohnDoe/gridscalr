import { describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import { formatNumber } from "../src/i18n/format";
import { pageIdFor } from "./helpers/pages";
import { area, measureLayerId, readinessProject, room } from "./helpers/takeoffWorkspace";
import {
  deriveUnderlag,
  measurementSchedule,
  spacesSchedule,
} from "./helpers/takeoffWorkspaceRowUnderlag";

describe("takeoff workspace row underlag — space rows", () => {
  it("derives contributing links, row exclusions, summary, reveal and stale space handling", () => {
    const project = readinessProject("project_underlag_space");
    const kitchen = room(project, "space_kitchen", "Kitchen", {
      number: "101",
      pageId: pageIdFor(2),
    });
    area(project, "item_hidden", { label: "Hidden link", spaceId: kitchen.id, visible: false });
    area(project, "item_excluded", {
      label: "Excluded link",
      spaceId: kitchen.id,
      excludedFromTakeoff: true,
    });
    area(project, "item_add", { label: "Add slab", spaceId: kitchen.id });
    const schedule = spacesSchedule(project, "sched_spaces");
    const before = JSON.stringify(project);
    const layerId = measureLayerId(project);
    const value = deriveUnderlag(project, schedule, `space:${kitchen.id}`)!;
    expect(value).toMatchObject({
      source: "spaces",
      identity: {
        entityId: kitchen.id,
        inResult: true,
        resolution: "resolved",
        space: { spaceId: kitchen.id, live: true },
        pageNumber: 2,
      },
      basics: { title: "Kitchen", spaceKind: "room", spaceNumber: "101", value: 1 },
      included: [
        { kind: "measurement", ref: { layerId, itemId: "item_add" }, value: 1, subtract: false },
      ],
      excluded: {
        row: [
          { reason: "hidden", entityIds: ["item_hidden"], sampleNames: ["Hidden link"] },
          { reason: "excluded", entityIds: ["item_excluded"], sampleNames: ["Excluded link"] },
        ],
        schedule: [],
      },
      notices: [],
      spaceArea: {
        source: "measured",
        areaM2: 1,
        measurementCount: 1,
        hiddenCount: 1,
        excludedCount: 1,
        warning: null,
      },
      navigation: {
        reveal: { kind: "item", itemId: "item_excluded", live: true },
        properties: null,
        space: { spaceId: kitchen.id, live: true },
      },
      link: { eligible: false, reason: "nonMeasurement", ref: null },
    });
    expect(JSON.stringify(project)).toBe(before);
    const stale = deriveUnderlag(project, schedule, "space:space_gone")!;
    expect(stale).toMatchObject({
      identity: {
        inResult: false,
        resolution: "stale",
        space: { spaceId: "space_gone", live: false },
      },
      included: [],
      notices: [{ code: "staleSource", severity: "warning", spaceId: "space_gone" }],
      spaceArea: null,
      navigation: { reveal: null, properties: null, space: { spaceId: "space_gone", live: false } },
    });
  });

  it("reports missing-scale links without derived area", () => {
    const project = readinessProject("project_underlag_noscale");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_unscaled", { label: "Unscaled link", spaceId: kitchen.id, scale: null });
    area(project, "item_add", { label: "Add slab", spaceId: kitchen.id });
    const noscaleSchedule = spacesSchedule(project, "sched_noscale");
    const value = deriveUnderlag(project, noscaleSchedule, `space:${kitchen.id}`)!;
    expect(value).toMatchObject({
      included: [],
      excluded: { row: [{ reason: "missingScale", entityIds: ["item_unscaled"] }] },
      notices: [{ code: "missingScale", severity: "warning", warning: "noScale" }],
      spaceArea: {
        source: "missing",
        areaM2: null,
        measurementCount: 2,
        uncalibratedCount: 1,
        warning: "noScale",
      },
      navigation: { reveal: { kind: "item", itemId: "item_unscaled" } },
    });
  });

  it("handles manual area, manual-unused and missing room area notices", () => {
    const project = readinessProject("project_underlag_manual");
    const kitchen = room(project, "space_kitchen", "Kitchen", {
      areaMode: "manual",
      areaM2: 25,
      pageId: pageIdFor(2),
    });
    const schedule = spacesSchedule(project, "sched_manual");
    const manual = deriveUnderlag(project, schedule, `space:${kitchen.id}`)!;
    expect(manual).toMatchObject({
      included: [
        {
          kind: "manualArea",
          ref: null,
          label: t("spaces.area.manual"),
          valueText: t("spaces.areaValue", { area: formatNumber(25, 2) }),
          value: 25,
        },
      ],
      notices: [{ code: "manualArea", severity: "info", spaceId: kitchen.id, amount: 25 }],
      excluded: { row: [] },
      spaceArea: { source: "manual", areaM2: 25, warning: null },
      navigation: { reveal: { kind: "page", page: 2, live: true } },
    });
    area(project, "item_add", { label: "Add slab", spaceId: kitchen.id });
    const measured = deriveUnderlag(project, schedule, `space:${kitchen.id}`)!;
    expect(measured).toMatchObject({
      included: [{ kind: "measurement", entityId: "item_add" }],
      notices: [{ code: "manualAreaUnused", severity: "warning", amount: 25 }],
      spaceArea: { source: "measured", areaM2: 1, manualUnused: true },
    });
    const emptyProject = readinessProject("project_underlag_missing_area");
    const emptyRoom = room(emptyProject, "space_empty", "Empty");
    const emptySchedule = spacesSchedule(emptyProject, "sched_empty");
    expect(deriveUnderlag(emptyProject, emptySchedule, `space:${emptyRoom.id}`)).toMatchObject({
      included: [],
      excluded: { row: [] },
      notices: [{ code: "missingArea", warning: "noMeasurement", spaceId: emptyRoom.id }],
      navigation: { reveal: null, space: { spaceId: emptyRoom.id, live: true } },
    });
  });

  it("handles clamped areas and schedule-level filtered spaces", () => {
    const project = readinessProject("project_underlag_clamped");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const hall = room(project, "space_hall", "Hall");
    const scale200 = { pointsPerMeter: 200, sourceUnit: "m" } as const;
    area(project, "item_add", { label: "Add slab", spaceId: kitchen.id, scale: scale200 });
    area(project, "item_subtract", { spaceId: kitchen.id, areaMode: "subtract" });
    const schedule = spacesSchedule(project, "sched_clamp", {
      filters: { spaceIds: [kitchen.id] },
    });
    const value = deriveUnderlag(project, schedule, `space:${kitchen.id}`)!;
    expect(value.included).toHaveLength(2);
    const subtract = value.included.find((entry) => entry.entityId === "item_subtract");
    expect(subtract).toMatchObject({ value: -1, subtract: true });
    expect(value).toMatchObject({
      excluded: {
        row: [{ reason: "clamped", scope: "row", entityIds: ["item_subtract"] }],
        schedule: [{ reason: "filtered", scope: "schedule", entityIds: [hall.id], count: 1 }],
      },
      notices: [{ code: "clampedArea", severity: "warning", amount: 0, count: 1 }],
      spaceArea: { source: "measured", areaM2: 0, measurementCount: 2, clamped: true },
    });
  });

  it("matches schedule sign and text conventions for subtract links", () => {
    const project = readinessProject("project_underlag_signed");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_cut", { label: "Cut", spaceId: kitchen.id, areaMode: "subtract" });
    area(project, "item_add", { label: "Add", spaceId: kitchen.id });
    const measuredSchedule = measurementSchedule(project, "sched_signed");
    const measuredCut = deriveUnderlag(project, measuredSchedule, "measurement:item_cut")!;
    const measuredAdd = deriveUnderlag(project, measuredSchedule, "measurement:item_add")!;
    const space = deriveUnderlag(
      project,
      spacesSchedule(project, "sched_signed_spaces"),
      `space:${kitchen.id}`,
    )!;
    const cut = space.included.find((entry) => entry.entityId === "item_cut")!;
    const add = space.included.find((entry) => entry.entityId === "item_add")!;
    expect(cut).toEqual(measuredCut.included[0]);
    expect(cut).toMatchObject({ subtract: true });
    expect(cut.valueText.startsWith(t("schedules.value.subtractPrefix"))).toBe(true);
    expect(cut.value).toBeLessThan(0);
    expect(add).toEqual(measuredAdd.included[0]);
    expect(add.subtract).toBe(false);
    expect(add.valueText.startsWith(t("schedules.value.subtractPrefix"))).toBe(false);
    expect(add.value).toBeGreaterThan(0);
  });
});
