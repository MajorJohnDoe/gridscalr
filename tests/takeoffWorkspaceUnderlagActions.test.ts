import { describe, expect, it } from "vitest";
import {
  takeoffRowUnderlagActions,
  takeoffWorkspaceRowUnderlag,
  type TakeoffRowUnderlagAction,
} from "../src/features/takeoffWorkspace";
import { removeItem } from "../src/model/layers";
import { pageIdFor } from "./helpers/pages";
import { area, measureLayerId, readinessProject, room } from "./helpers/takeoffWorkspace";
import {
  computeFor,
  measurementSchedule,
  spacesSchedule,
} from "./helpers/takeoffWorkspaceRowUnderlag";

function byId(actions: TakeoffRowUnderlagAction[], id: TakeoffRowUnderlagAction["id"]) {
  return actions.find((action) => action.id === id)!;
}

describe("takeoff workspace row underlag actions", () => {
  it("enables reveal and properties for a live measurement row without mutation", () => {
    const project = readinessProject("project_actions_measure");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_slab", { label: "Slab", spaceId: kitchen.id });
    const schedule = measurementSchedule(project, "sched_actions_measure");
    const before = JSON.stringify(project);
    const underlag = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      rowId: "measurement:item_slab",
    })!;
    const actions = takeoffRowUnderlagActions(underlag);
    expect(actions.map((action) => action.id)).toEqual(["reveal", "properties"]);
    expect(byId(actions, "reveal")).toMatchObject({
      enabled: true,
      reason: null,
      target: {
        kind: "item",
        pageId: pageIdFor(1),
        layerId: measureLayerId(project),
        itemId: "item_slab",
        live: true,
      },
    });
    expect(byId(actions, "properties")).toMatchObject({
      enabled: true,
      reason: null,
      target: {
        pageId: pageIdFor(1),
        layerId: measureLayerId(project),
        itemId: "item_slab",
        live: true,
      },
    });
    expect(JSON.stringify(project)).toBe(before);
  });

  it("enables linked-item reveal and space navigation for a live space row", () => {
    const project = readinessProject("project_actions_space");
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(2) });
    area(project, "item_slab", { label: "Slab", spaceId: kitchen.id });
    const schedule = spacesSchedule(project, "sched_actions_space");
    const actions = takeoffRowUnderlagActions(
      takeoffWorkspaceRowUnderlag({ project, schedule, rowId: `space:${kitchen.id}` })!,
    );
    expect(actions.map((action) => action.id)).toEqual(["reveal", "space"]);
    expect(byId(actions, "reveal")).toMatchObject({
      enabled: true,
      reason: null,
      target: {
        kind: "item",
        itemId: "item_slab",
        layerId: measureLayerId(project),
        live: true,
      },
    });
    expect(byId(actions, "space")).toMatchObject({
      enabled: true,
      reason: null,
      target: { spaceId: kitchen.id, live: true },
    });
  });

  it("uses the live page fallback for a space row without visible links", () => {
    const project = readinessProject("project_actions_page");
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(2) });
    const schedule = spacesSchedule(project, "sched_actions_page");
    const actions = takeoffRowUnderlagActions(
      takeoffWorkspaceRowUnderlag({ project, schedule, rowId: `space:${kitchen.id}` })!,
    );
    expect(byId(actions, "reveal")).toMatchObject({
      enabled: true,
      reason: null,
      target: { kind: "page", pageId: pageIdFor(2), page: 2, live: true },
    });
    expect(byId(actions, "space")).toMatchObject({ enabled: true, reason: null });
  });

  it("disables stale measurement targets with truthful reasons and no mutation", () => {
    const project = readinessProject("project_actions_stale_item");
    const layerId = measureLayerId(project);
    area(project, "item_gone", { label: "Gone" });
    const schedule = measurementSchedule(project, "sched_actions_stale");
    const { resolved, result } = computeFor(project, schedule);
    removeItem(project, layerId, "item_gone");
    const before = JSON.stringify(project);
    const underlag = takeoffWorkspaceRowUnderlag({
      project,
      schedule,
      view: resolved,
      result,
      rowId: "measurement:item_gone",
    })!;
    const actions = takeoffRowUnderlagActions(underlag);
    expect(byId(actions, "reveal")).toMatchObject({
      enabled: false,
      reason: "staleItem",
      target: { kind: "item", itemId: "item_gone", live: false },
    });
    expect(byId(actions, "properties")).toMatchObject({
      enabled: false,
      reason: "staleItem",
      target: { itemId: "item_gone", live: false },
    });
    expect(JSON.stringify(project)).toBe(before);

    const dangling = takeoffRowUnderlagActions(
      takeoffWorkspaceRowUnderlag({
        project,
        schedule,
        rowId: "measurement:item_ghost",
      })!,
    );
    expect(byId(dangling, "reveal")).toMatchObject({
      enabled: false,
      reason: "missingReveal",
      target: null,
    });
    expect(byId(dangling, "properties")).toMatchObject({
      enabled: false,
      reason: "missingProperties",
      target: null,
    });
  });

  it("disables stale space and stale-page fallback targets truthfully", () => {
    const project = readinessProject("project_actions_stale_space");
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(1) });
    const schedule = spacesSchedule(project, "sched_actions_stale_space");
    const { resolved, result } = computeFor(project, schedule);
    project.spaces = project.spaces.filter((space) => space.id !== kitchen.id);
    const before = JSON.stringify(project);
    const staleSpace = takeoffRowUnderlagActions(
      takeoffWorkspaceRowUnderlag({
        project,
        schedule,
        view: resolved,
        result,
        rowId: `space:${kitchen.id}`,
      })!,
    );
    expect(byId(staleSpace, "reveal")).toMatchObject({
      enabled: true,
      target: { kind: "page", page: 1, live: true },
    });
    expect(byId(staleSpace, "space")).toMatchObject({
      enabled: false,
      reason: "staleSpace",
      target: { spaceId: kitchen.id, live: false },
    });
    expect(JSON.stringify(project)).toBe(before);

    const pageProject = readinessProject("project_actions_stale_page");
    const hall = room(pageProject, "space_hall", "Hall", { pageId: pageIdFor(1) });
    const pageSchedule = spacesSchedule(pageProject, "sched_actions_stale_page");
    pageProject.pages = pageProject.pages.filter((page) => page.id !== pageIdFor(1));
    const stalePage = takeoffRowUnderlagActions(
      takeoffWorkspaceRowUnderlag({
        project: pageProject,
        schedule: pageSchedule,
        rowId: `space:${hall.id}`,
      })!,
    );
    expect(byId(stalePage, "reveal")).toMatchObject({
      enabled: false,
      reason: "stalePage",
      target: { kind: "page", pageId: pageIdFor(1), page: 0, live: false },
    });
    expect(byId(stalePage, "space")).toMatchObject({ enabled: true, reason: null });
  });

  it("reports missing targets for synthetic absent navigation", () => {
    const absent = { reveal: null, properties: null, space: null };
    const measurement = takeoffRowUnderlagActions({ source: "measurements", navigation: absent });
    expect(byId(measurement, "reveal")).toMatchObject({
      enabled: false,
      reason: "missingReveal",
    });
    expect(byId(measurement, "properties")).toMatchObject({
      enabled: false,
      reason: "missingProperties",
    });
    expect(measurement.some((action) => action.id === "space")).toBe(false);
    const spaces = takeoffRowUnderlagActions({ source: "spaces", navigation: absent });
    expect(byId(spaces, "reveal")).toMatchObject({ enabled: false, reason: "missingReveal" });
    expect(byId(spaces, "space")).toMatchObject({ enabled: false, reason: "missingSpace" });
    expect(spaces.some((action) => action.id === "properties")).toBe(false);
  });
});
