// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  cloneTakeoffWorkspaceSessionState,
  createTakeoffWorkspaceSessionState,
  resetTakeoffWorkspaceScheduleView,
  setTakeoffWorkspaceRailSearch,
  setTakeoffWorkspaceScheduleView,
  syncTakeoffWorkspaceSession,
  toggleTakeoffWorkspaceCollapsedGroup,
} from "../src/features/takeoffWorkspace";
import {
  cachedSchedule,
  clearScheduleCache,
  computeSchedule,
  resolveScheduleView,
  scheduleDisplayEntries,
} from "../src/features/schedules";
import { createSpace, emptySpaceDraft } from "../src/features/spaces";
import { t } from "../src/i18n";
import { addItem, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition, Space } from "../src/model/types";
import { pageIdFor } from "./helpers/pages";
import { makeWorkspaceProject } from "./helpers/takeoffWorkspace";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function addLength(
  project: Project,
  id: string,
  label: string,
  options: { page?: number; categoryId?: string; spaceId?: string; meters?: number } = {},
): MarkupItem {
  const layer = layersForKind(project, "measure")[0];
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(options.page ?? 1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: (options.meters ?? 1) * 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    label,
    ...(options.categoryId ? { categoryId: options.categoryId } : {}),
    ...(options.spaceId ? { spaceId: options.spaceId } : {}),
  };
  addItem(project, layer.id, item);
  return item;
}

function makeSpace(project: Project, name: string, overrides: Partial<Space> = {}): Space {
  const created = createSpace(project, {
    ...emptySpaceDraft(project.spaces),
    name,
    kind: overrides.kind ?? "room",
  });
  expect(created.problems).toEqual([]);
  Object.assign(created.space!, overrides);
  return created.space!;
}

function addSchedule(
  project: Project,
  entry: Partial<ScheduleDefinition> & Pick<ScheduleDefinition, "id" | "name" | "source">,
): ScheduleDefinition {
  const schedule: ScheduleDefinition = {
    rowMode: "items",
    columns: [
      { id: `${entry.id}_c1`, field: entry.source === "spaces" ? "name" : "label", visible: true },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...entry,
  };
  project.schedules.push(schedule);
  return schedule;
}

describe("schedule view model", () => {
  it("sanitizes session view state and resets it on project identity change", () => {
    let state = createTakeoffWorkspaceSessionState("p1\u0000a");
    expect(
      cloneTakeoffWorkspaceSessionState({
        scheduleViews: {
          sched_1: {
            filters: { pageId: " page_1 ", categoryId: "" },
            search: " ash ",
            groupBy: " category ",
            hiddenColumnIds: ["c1", "c1"],
          },
        },
      } as never).scheduleViews.sched_1,
    ).toEqual({
      filters: { pageId: "page_1" },
      search: " ash ",
      groupBy: "category",
      hiddenColumnIds: ["c1"],
    });
    state = setTakeoffWorkspaceRailSearch(state, "wall");
    state = setTakeoffWorkspaceScheduleView(state, "sched_1", {
      filters: { categoryId: "cat_wall" },
      search: "beam",
      groupBy: "category",
      hiddenColumnIds: ["c2"],
    });
    state = toggleTakeoffWorkspaceCollapsedGroup(state, "sched_1", "category:wall");
    expect(state.scheduleRailSearch).toBe("wall");
    expect(state.scheduleViews.sched_1.search).toBe("beam");
    expect(state.collapsedGroups.sched_1).toEqual(["category:wall"]);

    state = toggleTakeoffWorkspaceCollapsedGroup(state, "sched_1", "category:wall");
    expect(state.collapsedGroups.sched_1).toBeUndefined();
    const reset = resetTakeoffWorkspaceScheduleView(state, "sched_1");
    expect(reset.scheduleViews.sched_1).toBeUndefined();
    expect(reset.scheduleRailSearch).toBe("wall");

    const same = syncTakeoffWorkspaceSession(state, "p1\u0000a");
    expect(same.scheduleViews.sched_1.search).toBe("beam");
    const replacedSource = syncTakeoffWorkspaceSession(state, "p1\u0000b");
    expect(replacedSource).toEqual(createTakeoffWorkspaceSessionState("p1\u0000b"));
  });

  it("handles prototype-named schedule ids across session map set/reset/clone and identity reset", () => {
    const ids = ["toString", "constructor", "hasOwnProperty", "__proto__"];
    let state = createTakeoffWorkspaceSessionState("p1\u0000a");
    expect(state.scheduleViews["toString"]).toBeUndefined();
    expect(state.collapsedGroups["constructor"]).toBeUndefined();
    for (const [index, id] of ids.entries()) {
      state = setTakeoffWorkspaceScheduleView(state, id, {
        filters: { pageId: `page_${index}` },
        search: `query_${index}`,
        hiddenColumnIds: [`col_${index}`],
      });
      state = toggleTakeoffWorkspaceCollapsedGroup(state, id, `group_${index}`);
      expect(Object.hasOwn(state.scheduleViews, id)).toBe(true);
      expect(state.scheduleViews[id].search).toBe(`query_${index}`);
      expect(state.collapsedGroups[id]).toEqual([`group_${index}`]);
    }
    state = toggleTakeoffWorkspaceCollapsedGroup(state, "constructor", "group_1");
    expect(Object.hasOwn(state.collapsedGroups, "constructor")).toBe(false);
    const clone = cloneTakeoffWorkspaceSessionState(state);
    expect(Object.hasOwn(clone.scheduleViews, "toString")).toBe(true);
    expect(clone.scheduleViews["toString"].search).toBe("query_0");
    expect(clone.collapsedGroups["__proto__"]).toEqual(["group_3"]);
    const reset = resetTakeoffWorkspaceScheduleView(clone, "toString");
    expect(Object.hasOwn(reset.scheduleViews, "toString")).toBe(false);
    expect(reset.scheduleViews["toString"]).toBeUndefined();
    expect(reset.scheduleViews["constructor"].search).toBe("query_1");
    const nextIdentity = syncTakeoffWorkspaceSession(reset, "p1\u0000b");
    expect(Object.hasOwn(nextIdentity.scheduleViews, "constructor")).toBe(false);
    expect(nextIdentity.scheduleViews["toString"]).toBeUndefined();
    expect(nextIdentity.collapsedGroups["constructor"]).toBeUndefined();
    const fresh = toggleTakeoffWorkspaceCollapsedGroup(nextIdentity, "toString", "group");
    expect(fresh.collapsedGroups["toString"]).toEqual(["group"]);
  });

  it("derives production filter options, ignores stale selections and maps options to compute", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const schedule = project.schedules[0];
    schedule.groupBy = "category";
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    addLength(project, "item_beam", "Beam", { page: 2, categoryId: floor.id });

    const controls = resolveScheduleView(project, schedule, {
      filters: { pageId: "page_missing", categoryId: floor.id },
      search: "beam",
      groupBy: "page",
      hiddenColumnIds: ["c2", "missing_col"],
    });
    expect(controls.filters.map((entry) => entry.key)).toEqual([
      "pageId",
      "categoryId",
      "spaceId",
      "countTypeId",
    ]);
    expect(controls.filters.find((entry) => entry.key === "categoryId")?.options).toEqual(
      expect.arrayContaining([
        { value: wall.id, label: "Wall" },
        { value: floor.id, label: "Floor" },
      ]),
    );
    expect(controls.filterValues).toEqual({ categoryId: floor.id });
    expect(controls.computeOptions).toEqual({
      extra: { categoryIds: [floor.id] },
      search: "beam",
      groupBy: "page",
      hiddenColumnIds: ["c2"],
    });
    expect(controls.columns.map((entry) => entry.id)).toEqual(["c1", "c2", "c3"]);
    expect(controls.groupOptions.some((entry) => entry.value === "page")).toBe(true);
    expect(controls.active).toBe(true);

    const staleGroup = resolveScheduleView(project, schedule, { groupBy: "nope" });
    expect(staleGroup.groupByValue).toBe("category");
    expect(staleGroup.computeOptions.groupBy).toBeUndefined();
    expect(staleGroup.active).toBe(false);

    const noGroup = resolveScheduleView(project, schedule, { groupBy: null });
    expect(noGroup.groupByValue).toBe("");
    expect(noGroup.computeOptions.groupBy).toBeNull();
    expect(noGroup.active).toBe(true);

    const hiddenAll = resolveScheduleView(project, schedule, {
      hiddenColumnIds: ["c1", "c2", "c3"],
    });
    expect(hiddenAll.hiddenColumnIds).toEqual(["c2", "c3"]);
  });

  it("derives space filters/kind labels and does not invent missing values", () => {
    const project = makeWorkspaceProject();
    project.schedules = [];
    project.spaces[0].floor = "Plan 1";
    project.spaces[0].status = "ok";
    project.spaces[0].usage = "Storage";
    const room = makeSpace(project, "Room 202", { floor: "Plan 2", status: "warning" });
    const schedule = addSchedule(project, {
      id: "sched_spaces",
      name: "Rooms",
      source: "spaces",
      columns: [
        { id: "c1", field: "name", visible: true },
        { id: "c2", field: "floor", visible: true },
        { id: "c3", field: "kind", visible: true },
        { id: "c4", field: "status", visible: true },
        { id: "c5", field: "usage", visible: true },
      ],
    });
    const resolved = resolveScheduleView(project, schedule, {
      filters: { floor: "Plan 2", kind: "room", status: "warning" },
    });
    expect(resolved.filters.map((entry) => entry.key)).toEqual([
      "floor",
      "kind",
      "status",
      "usage",
    ]);
    expect(resolved.filters.find((entry) => entry.key === "floor")?.options).toEqual([
      { value: "Plan 1", label: "Plan 1" },
      { value: "Plan 2", label: "Plan 2" },
    ]);
    expect(resolved.filters.find((entry) => entry.key === "kind")?.options).toContainEqual({
      value: "room",
      label: t("fields.spaceKind.room"),
    });
    expect(resolved.computeOptions.fieldFilters).toEqual({
      floor: "Plan 2",
      kind: t("fields.spaceKind.room"),
      status: "warning",
    });
    const result = computeSchedule(project, schedule, resolved.computeOptions);
    expect(result.rows.map((row) => row.entityId)).toEqual([room.id]);
    expect(result.rows[0].values.kind.text).toBe(t("fields.spaceKind.room"));
  });

  it("recomputes rows, groups, subtotals and totals from search/filters and keeps the cache key complete", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    schedule.groupBy = "category";
    schedule.totals = [{ field: "value", op: "sum" }];
    addLength(project, "item_beta", "Beta wall", { categoryId: wall.id, meters: 2 });
    addLength(project, "item_gamma", "Gamma floor", { categoryId: floor.id, meters: 3 });

    const searched = computeSchedule(project, schedule, { search: "BETA" });
    expect(searched.rowCount).toBe(1);
    expect(searched.groups.map((group) => group.label)).toEqual(["Wall"]);
    expect(searched.totals[0].value).toBeCloseTo(2, 6);
    expect(searched.groups[0].subtotals[0].value).toBeCloseTo(2, 6);

    const ungrouped = computeSchedule(project, schedule, { groupBy: null, search: "gamma" });
    expect(ungrouped.groups).toEqual([]);
    expect(ungrouped.rows.map((row) => row.entityId)).toEqual(["item_gamma"]);

    const hidden = computeSchedule(project, schedule, { hiddenColumnIds: ["c2"] });
    expect(hidden.columns.map((column) => column.field)).toEqual(["label", "value"]);
    expect(hidden.rows[0].cells).toHaveLength(2);
    const hiddenAll = computeSchedule(project, schedule, { hiddenColumnIds: ["c1", "c2", "c3"] });
    expect(hiddenAll.columns).toHaveLength(1);
    const footOnly = computeSchedule(project, schedule, { hiddenColumnIds: ["c3"] });
    expect(footOnly.columns.map((column) => column.field)).toEqual(["label", "category"]);

    clearScheduleCache();
    const base = cachedSchedule(9, project, schedule);
    expect(cachedSchedule(9, project, schedule)).toBe(base);
    const withSearch = cachedSchedule(9, project, schedule, { search: "beta" });
    const withGroup = cachedSchedule(9, project, schedule, { groupBy: null });
    const withHidden = cachedSchedule(9, project, schedule, { hiddenColumnIds: ["c2"] });
    const withExtra = cachedSchedule(9, project, schedule, {
      extra: { categoryIds: [floor.id] },
    });
    expect(new Set([base, withSearch, withGroup, withHidden, withExtra]).size).toBe(5);
    expect(withSearch.rowCount).toBe(1);
  });

  it("renders rows when session grouping is removed from a grouped schedule", () => {
    const project = makeWorkspaceProject();
    const schedule = project.schedules[0];
    schedule.rowMode = "grouped";
    schedule.groupBy = "category";
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
    ];
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    addLength(project, "item_floor", "Floor slab", { categoryId: floor.id });

    const saved = computeSchedule(project, schedule);
    expect(saved.rowMode).toBe("grouped");
    expect(saved.groups.length).toBeGreaterThan(0);
    expect(scheduleDisplayEntries(saved).every((entry) => entry.type === "group")).toBe(true);

    const resolved = resolveScheduleView(project, schedule, { groupBy: null });
    const result = computeSchedule(project, schedule, resolved.computeOptions);
    expect(result.rowMode).toBe("items");
    expect(result.groups).toEqual([]);
    expect(result.rows.length).toBeGreaterThan(0);
    const entries = scheduleDisplayEntries(result);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((entry) => entry.type === "row")).toBe(true);
  });

  it("uses hidden column labels for totals and group subtotals", () => {
    const project = makeWorkspaceProject();
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", label: "Painted area", visible: true },
      { id: "c3", field: "category", label: "Trade", visible: true },
    ];
    schedule.groupBy = "category";
    schedule.totals = [{ field: "value", op: "sum" }];
    addLength(project, "item_custom", "Custom wall", { meters: 4 });

    const result = computeSchedule(project, schedule, { hiddenColumnIds: ["c2", "c3"] });
    const expected = t("schedules.total.label", {
      field: "Painted area",
      op: t("schedules.totalOp.sum"),
    });
    expect(result.columns.map((column) => column.field)).toEqual(["label"]);
    expect(result.totals[0].label).toBe(expected);
    expect(result.groups[0].subtotals[0].label).toBe(expected);
  });

  it("keeps crafted hidden-column ids distinct in the cache key", () => {
    const project = makeWorkspaceProject();
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "a", field: "label", visible: true },
      { id: "b", field: "value", visible: true },
    ];
    clearScheduleCache();
    const commaId = cachedSchedule(11, project, schedule, { hiddenColumnIds: ["a,b"] });
    const twoIds = cachedSchedule(11, project, schedule, { hiddenColumnIds: ["a", "b"] });
    expect(commaId).not.toBe(twoIds);
    expect(commaId.columns.map((column) => column.column.id)).toEqual(["a", "b"]);
    expect(twoIds.columns.map((column) => column.column.id)).toEqual(["a"]);
  });
});
