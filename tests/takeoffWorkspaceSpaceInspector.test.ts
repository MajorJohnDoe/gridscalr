import { describe, expect, it } from "vitest";
import { takeoffSpaceInspector } from "../src/features/takeoffWorkspace";
import { area, length, measureLayerId, readinessProject, room } from "./helpers/takeoffWorkspace";

describe("takeoff workspace Utrymmen inspector model", () => {
  it("returns null without a live selected space", () => {
    const project = readinessProject("project_space_inspector_missing");
    room(project, "space_kitchen", "Kitchen");
    expect(takeoffSpaceInspector(null, "space_kitchen")).toBeNull();
    expect(takeoffSpaceInspector(project, null)).toBeNull();
    expect(takeoffSpaceInspector(project, "space_missing")).toBeNull();
  });

  it("derives linked entries, flags, counts, area and visibleLink from SpaceArea", () => {
    const project = readinessProject("project_space_inspector_linked");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const layerId = measureLayerId(project);
    const hidden = area(project, "item_hidden", { visible: false, spaceId: kitchen.id });
    const slab = area(project, "item_slab", {
      label: "Slab",
      room: "Kitchen",
      spaceId: kitchen.id,
    });
    const shaft = area(project, "item_shaft", { areaMode: "subtract", spaceId: kitchen.id });
    const locked = area(project, "item_locked", { locked: true, spaceId: kitchen.id });
    const excluded = area(project, "item_excluded", {
      excludedFromTakeoff: true,
      spaceId: kitchen.id,
    });
    const model = takeoffSpaceInspector(project, kitchen.id)!;
    expect(model.area).toMatchObject({
      areaM2: 1,
      source: "measured",
      measurementCount: 3,
      hiddenCount: 1,
      excludedCount: 1,
      warning: null,
    });
    expect(model.links.map((entry) => entry.ref)).toEqual(
      [hidden, slab, shaft, locked, excluded].map((item) => ({ layerId, itemId: item.id })),
    );
    const byId = new Map(model.links.map((entry) => [entry.ref.itemId, entry]));
    expect(byId.get(hidden.id)).toMatchObject({ visible: false, countedInTakeoff: true });
    expect(byId.get(slab.id)).toMatchObject({
      label: "Slab",
      room: "Kitchen",
      visible: true,
      locked: false,
      countedInTakeoff: true,
    });
    expect(byId.get(shaft.id)).toMatchObject({ subtract: true, areaM2: 1 });
    expect(byId.get(locked.id)).toMatchObject({ visible: true, locked: true });
    expect(byId.get(excluded.id)).toMatchObject({ visible: true, countedInTakeoff: false });
    expect(model.visibleLink?.ref.itemId).toBe(slab.id);
  });

  it("reports each missing-area warning and manual/clamped values", () => {
    const project = readinessProject("project_space_inspector_warnings");
    const inspect = (id: string) => takeoffSpaceInspector(project, id)!;
    const hidden = room(project, "space_hidden", "Hidden");
    const excluded = room(project, "space_excluded", "Excluded");
    const noScale = room(project, "space_scale", "No scale");
    const manualMissing = room(project, "space_manual_missing", "Manual missing", {
      areaMode: "manual",
    });
    const manualUnused = room(project, "space_manual_unused", "Manual unused", {
      areaMode: "manual",
      areaM2: 5,
    });
    const clamped = room(project, "space_clamped", "Clamped");
    const empty = room(project, "space_empty", "Empty");
    area(project, "item_hidden_only", { visible: false, spaceId: hidden.id });
    area(project, "item_excluded_only", { excludedFromTakeoff: true, spaceId: excluded.id });
    area(project, "item_no_scale", { scale: null, spaceId: noScale.id });
    area(project, "item_manual_unused", { spaceId: manualUnused.id });
    area(project, "item_clamped_add", {
      scale: { pointsPerMeter: 400, sourceUnit: "m" },
      spaceId: clamped.id,
    });
    area(project, "item_clamped_sub", { areaMode: "subtract", spaceId: clamped.id });
    const check = (id: string, expected: Record<string, unknown>) =>
      expect(inspect(id).area).toMatchObject(expected);
    check(hidden.id, { areaM2: null, warning: "hiddenOnly", hiddenCount: 1 });
    check(excluded.id, {
      areaM2: null,
      source: "missing",
      warning: "excludedOnly",
      excludedCount: 1,
      measurementCount: 0,
    });
    check(noScale.id, { areaM2: null, warning: "noScale", uncalibratedCount: 1 });
    check(manualMissing.id, { areaM2: null, source: "missing", warning: "manualMissing" });
    check(manualUnused.id, {
      areaM2: 1,
      source: "measured",
      manualM2: 5,
      manualUnused: true,
    });
    check(clamped.id, { areaM2: 0, source: "measured", clamped: true, measurementCount: 2 });
    check(empty.id, { areaM2: null, warning: "noMeasurement", measurementCount: 0 });
    expect([
      inspect(hidden.id).visibleLink,
      inspect(excluded.id).visibleLink?.countedInTakeoff,
    ]).toEqual([null, false]);
  });

  it("lists ordered candidates, allows moves and hidden items, and excludes no-ops, locked and non-area", () => {
    const project = readinessProject("project_space_inspector_candidates");
    const ground = room(project, "space_ground", "Ground", { kind: "building" });
    const kitchen = room(project, "space_kitchen", "Kitchen", { parentId: ground.id });
    const hall = room(project, "space_hall", "Hall", { parentId: ground.id });
    const layerId = measureLayerId(project);
    area(project, "item_candidate_a", { label: "Candidate A", room: "Kitchen" });
    area(project, "item_candidate_hidden", { visible: false });
    area(project, "item_candidate_move", { spaceId: hall.id });
    area(project, "item_same_space", { spaceId: kitchen.id });
    area(project, "item_locked", { locked: true });
    length(project, "item_length");
    area(project, "item_stale_link", { spaceId: "space_gone" });
    area(project, "item_candidate_last", { label: "Candidate H" });
    const model = takeoffSpaceInspector(project, kitchen.id)!;
    const ids = [
      "item_candidate_a",
      "item_candidate_hidden",
      "item_candidate_move",
      "item_stale_link",
      "item_candidate_last",
    ];
    expect(model.candidates.map((entry) => entry.ref)).toEqual(
      ids.map((itemId) => ({ layerId, itemId })),
    );
    const [first, hidden, move, stale] = model.candidates;
    expect(first).toMatchObject({
      label: "Candidate A",
      pageNumber: 1,
      categoryName: "Other",
      room: "Kitchen",
      areaM2: 1,
      visible: true,
    });
    expect(hidden).toMatchObject({ visible: false, linkedSpaceId: null });
    expect(move).toMatchObject({ linkedSpaceId: hall.id, linkedSpaceName: "Hall", visible: true });
    expect(stale).toMatchObject({ linkedSpaceId: null, linkedSpaceName: null });
    expect(takeoffSpaceInspector(project, kitchen.id)).toEqual(model);
  });
});
