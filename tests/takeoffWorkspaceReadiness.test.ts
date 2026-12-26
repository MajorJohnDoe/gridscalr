// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  cachedSchedule,
  clearScheduleCache,
  computeSchedule,
  resolveScheduleView,
  SCHEDULE_VIEW_MISSING_SPACE,
} from "../src/features/schedules";
import {
  createTakeoffWorkspaceSessionState,
  resetTakeoffWorkspaceScheduleView,
  setTakeoffWorkspaceScheduleView,
  takeoffWorkspaceReadiness,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { addLayer } from "../src/model/layers";
import { pageIdFor } from "./helpers/pages";
import {
  area,
  calibrate,
  length,
  measureLayerId,
  readinessProject,
  room,
  addScheduleEntry,
} from "./helpers/takeoffWorkspace";
const NOW = "2026-01-01T00:00:00.000Z";
describe("takeoff workspace readiness", () => {
  it("returns zero counts for empty or absent projects fresh on every call", () => {
    expect(takeoffWorkspaceReadiness(null)).toEqual({
      areasMissingSpace: { count: 0, items: [] },
      roomsMissingArea: { count: 0, rooms: [] },
      roomNamesMissingSpace: { count: 0, names: [] },
      pageScale: { count: 0, pages: [], total: 0 },
    });
    const empty = readinessProject();
    empty.pages = [];
    expect(takeoffWorkspaceReadiness(empty)).toEqual(takeoffWorkspaceReadiness(null));
    const project = readinessProject("project_readiness", 1);
    const first = takeoffWorkspaceReadiness(project);
    expect(first.pageScale).toEqual({
      count: 1,
      pages: [{ id: pageIdFor(1), number: 1 }],
      total: 1,
    });
    room(project, "space_room", "Kitchen");
    expect(takeoffWorkspaceReadiness(project).roomsMissingArea).toEqual({
      count: 1,
      rooms: [{ id: "space_room", name: "Kitchen" }],
    });
  });
  it("counts visible, takeoff-counted areas without a valid space, including locked items", () => {
    const project = readinessProject("project_areas", 1);
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_missing", { label: "Loose slab" });
    area(project, "item_stale", { spaceId: "space_gone" });
    area(project, "item_linked", { spaceId: "space_kitchen", label: "Kitchen slab" });
    area(project, "item_hidden", { visible: false, label: "Hidden slab" });
    area(project, "item_excluded", { excludedFromTakeoff: true, label: "Excluded slab" });
    area(project, "item_locked", { locked: true, label: "Locked slab" });
    length(project, "item_length");
    const parent = addLayer(project, "measure");
    parent.visible = false;
    const child = addLayer(project, "measure");
    child.parentId = parent.id;
    area(project, "item_hidden_ancestor", { label: "Ancestor hidden" }, child.id);
    const layerId = measureLayerId(project);
    const before = JSON.stringify(project);
    expect(takeoffWorkspaceReadiness(project).areasMissingSpace).toEqual({
      count: 3,
      items: [
        { itemId: "item_missing", layerId, pageId: pageIdFor(1), name: "Loose slab" },
        { itemId: "item_stale", layerId, pageId: pageIdFor(1), name: "item_stale" },
        { itemId: "item_locked", layerId, pageId: pageIdFor(1), name: "Locked slab" },
      ],
    });
    expect(JSON.stringify(project)).toBe(before);
  });
  it("counts rooms without a derived area and ignores other space kinds and manual areas", () => {
    const project = readinessProject("project_rooms");
    room(project, "space_building", "House", { kind: "building" });
    room(project, "space_empty", "Kitchen");
    room(project, "space_measured", "Hall");
    room(project, "space_hidden", "Storage");
    room(project, "space_excluded", "Annex");
    room(project, "space_manual", "Office", { areaMode: "manual", areaM2: 12 });
    area(project, "item_hall", { spaceId: "space_measured" });
    area(project, "item_storage_hidden", { spaceId: "space_hidden", visible: false });
    area(project, "item_annex_excluded", {
      spaceId: "space_excluded",
      excludedFromTakeoff: true,
    });
    expect(takeoffWorkspaceReadiness(project).roomsMissingArea).toEqual({
      count: 3,
      rooms: [
        { id: "space_empty", name: "Kitchen" },
        { id: "space_hidden", name: "Storage" },
        { id: "space_excluded", name: "Annex" },
      ],
    });
  });
  it("reuses roomTextCandidates pending entries without duplicating inference", () => {
    const project = readinessProject("project_names", 1);
    room(project, "space_kitchen", "Kitchen");
    length(project, "item_one", { room: "Office" });
    length(project, "item_two", { room: " office ", visible: false });
    length(project, "item_existing", { room: "kitchen" });
    expect(takeoffWorkspaceReadiness(project).roomNamesMissingSpace).toEqual({
      count: 1,
      names: ["Office"],
    });
  });
  it("tracks pages without a usable scale in project order", () => {
    const project = readinessProject("project_scale", 3);
    calibrate(project, 0);
    project.pages[2].state.calibration = {
      id: "cal_invalid",
      source: "manual",
      ratio: 0,
      pointsPerMeter: 0,
      createdAt: NOW,
    };
    expect(takeoffWorkspaceReadiness(project).pageScale).toEqual({
      count: 2,
      pages: [
        { id: pageIdFor(2), number: 2 },
        { id: pageIdFor(3), number: 3 },
      ],
      total: 3,
    });
    calibrate(project, 1);
    calibrate(project, 2);
    expect(takeoffWorkspaceReadiness(project).pageScale).toEqual({
      count: 0,
      pages: [],
      total: 3,
    });
  });
});
function seedFixture() {
  const project = readinessProject("project_filter");
  const kitchen = room(project, "space_kitchen", "Kitchen");
  const floor = project.categories.find((entry) => entry.name === "Floor")!;
  const wall = project.categories.find((entry) => entry.name === "Wall")!;
  area(project, "item_linked", { categoryId: floor.id, spaceId: kitchen.id, label: "Linked" });
  area(project, "item_missing", { categoryId: floor.id, label: "Missing" });
  area(project, "item_stale", { categoryId: wall.id, spaceId: "space_gone", label: "Stale" });
  area(project, "item_hidden", { categoryId: floor.id, label: "Hidden", visible: false });
  area(project, "item_excluded", {
    categoryId: floor.id,
    label: "Excluded",
    excludedFromTakeoff: true,
  });
  const missingSchedule = addScheduleEntry(project, "sched_missing", "Areas", "measurements", {
    groupBy: "category",
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "space", visible: true },
      { id: "c3", field: "category", visible: true },
      { id: "c4", field: "value", visible: true },
    ],
    totals: [{ field: "value", op: "sum" }],
  });
  return { project, kitchen, wall, missingSchedule };
}
describe("Mängdscheman missing-space view filter", () => {
  it("adds a missing-space option and filters rows with no valid linked space", () => {
    const { project, kitchen, missingSchedule } = seedFixture();
    const resolved = resolveScheduleView(project, missingSchedule, {
      filters: { spaceId: SCHEDULE_VIEW_MISSING_SPACE },
    });
    const spaceFilter = resolved.filters.find((entry) => entry.key === "spaceId")!;
    expect(spaceFilter.label).toBe(t("schedules.filter.space"));
    expect(spaceFilter.options).toEqual([
      { value: kitchen.id, label: "Kitchen" },
      { value: SCHEDULE_VIEW_MISSING_SPACE, label: t("schedules.filter.missingSpace") },
    ]);
    expect(resolved.filterValues).toEqual({ spaceId: SCHEDULE_VIEW_MISSING_SPACE });
    expect(resolved.computeOptions).toEqual({ extra: { spaceIds: [SCHEDULE_VIEW_MISSING_SPACE] } });
    expect(resolved.active).toBe(true);
    const result = computeSchedule(project, missingSchedule, resolved.computeOptions);
    expect(result.rows.map((row) => row.entityId)).toEqual(["item_missing", "item_stale"]);
    expect(result.groups.map((group) => group.label)).toEqual(["Floor", "Wall"]);
    expect(result.totals[0].value).toBeCloseTo(2, 6);
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    missingSchedule.filters = { categoryIds: [floor.id] };
    const searched = resolveScheduleView(project, missingSchedule, {
      filters: { spaceId: SCHEDULE_VIEW_MISSING_SPACE },
      search: "missing",
    });
    const composed = computeSchedule(project, missingSchedule, searched.computeOptions);
    expect(composed.rows.map((row) => row.entityId)).toEqual(["item_missing"]);
    expect(composed.groups.map((group) => group.label)).toEqual(["Floor"]);
    expect(composed.totals[0].value).toBeCloseTo(1, 6);
    expect(composed.rows[0].values.space.text).toBe("");
  });
  it("keeps the missing-space option out of space schedules", () => {
    const { project } = seedFixture();
    const spaces = addScheduleEntry(project, "sched_spaces", "Rooms", "spaces");
    const resolved = resolveScheduleView(project, spaces, {
      filters: { spaceId: SCHEDULE_VIEW_MISSING_SPACE },
    });
    expect(resolved.filters.map((entry) => entry.key)).not.toContain("spaceId");
    expect(resolved.filterValues).toEqual({});
    expect(resolved.active).toBe(false);
  });
  it("separates the missing-space cache entry from base and real-space views", () => {
    const { project, kitchen, missingSchedule } = seedFixture();
    clearScheduleCache();
    const base = cachedSchedule(21, project, missingSchedule);
    const realSpace = cachedSchedule(21, project, missingSchedule, {
      extra: { spaceIds: [kitchen.id] },
    });
    const missing = cachedSchedule(21, project, missingSchedule, {
      extra: { spaceIds: [SCHEDULE_VIEW_MISSING_SPACE] },
    });
    const resolved = resolveScheduleView(project, missingSchedule, {
      filters: { spaceId: SCHEDULE_VIEW_MISSING_SPACE },
    });
    expect(cachedSchedule(21, project, missingSchedule, resolved.computeOptions)).toBe(missing);
    expect(new Set([base, realSpace, missing]).size).toBe(3);
    expect(base.rows.map((row) => row.entityId)).toEqual([
      "item_linked",
      "item_missing",
      "item_stale",
    ]);
    expect(realSpace.rows.map((row) => row.entityId)).toEqual(["item_linked"]);
    expect(missing.rows.map((row) => row.entityId)).toEqual(["item_missing", "item_stale"]);
  });
  it("stores the filter session-only and clears it on reset without touching the definition", () => {
    const { project, missingSchedule } = seedFixture();
    const before = JSON.stringify(project);
    let state = createTakeoffWorkspaceSessionState("project\u0000a");
    state = setTakeoffWorkspaceScheduleView(state, missingSchedule.id, {
      filters: { spaceId: SCHEDULE_VIEW_MISSING_SPACE },
      search: "Missing",
    });
    const active = resolveScheduleView(
      project,
      missingSchedule,
      state.scheduleViews[missingSchedule.id],
    );
    expect(active.active).toBe(true);
    expect(active.filterValues.spaceId).toBe(SCHEDULE_VIEW_MISSING_SPACE);
    const reset = resetTakeoffWorkspaceScheduleView(state, missingSchedule.id);
    expect(Object.hasOwn(reset.scheduleViews, missingSchedule.id)).toBe(false);
    expect(Object.hasOwn(state.scheduleViews, missingSchedule.id)).toBe(true);
    expect(
      resolveScheduleView(project, missingSchedule, reset.scheduleViews[missingSchedule.id]).active,
    ).toBe(false);
    expect(JSON.stringify(project)).toBe(before);
  });
});
