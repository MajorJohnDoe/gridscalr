// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import {
  computeSchedule,
  resolveScheduleView,
  type ScheduleResult,
} from "../src/features/schedules";
import { t } from "../src/i18n";
import type { ScheduleViewState } from "../src/model/scheduleView";
import { removeItem } from "../src/model/layers";
import type { Project, ScheduleDefinition } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  MEASUREMENT_COLUMNS,
  SPACE_COLUMNS,
  cleanupInspectorTest,
  directInspector,
  inspectorElement,
  inspectorQuery,
  scheduleView,
  spaceProject,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  length,
  measureLayerId,
  mountWorkspace,
  room,
  snapshot,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;
const q = <T extends HTMLElement>(selector: string): T | null =>
  inspectorQuery<T>(mounted!, selector);

function compute(
  project: Project,
  schedule: ScheduleDefinition,
  viewState?: Partial<ScheduleViewState>,
): { resolved: ReturnType<typeof resolveScheduleView>; result: ScheduleResult } {
  const resolved = resolveScheduleView(project, schedule, viewState);
  const result = computeSchedule(project, schedule, resolved.computeOptions);
  return { resolved, result };
}

afterEach(() => {
  cleanupInspectorTest(mounted);
  mounted = null;
});

describe("Mängdscheman Radens underlag inspector — stale underlag and schedule switch", () => {
  it("renders stale, dangling and not-in-result underlag without throwing or blanking", () => {
    const project = spaceProject("project_insp_direct_stale");
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(1) });
    const scheduleSpaces = addScheduleEntry(project, "sched_direct_spaces", "Rooms", "spaces", {
      columns: SPACE_COLUMNS,
    });
    const spacesSnapshot = compute(project, scheduleSpaces);
    const staleSpace = directInspector({
      project: { ...project, spaces: [] },
      schedule: scheduleSpaces,
      view: spacesSnapshot.resolved,
      result: spacesSnapshot.result,
      rowId: `space:${kitchen.id}`,
    });
    expect(staleSpace.querySelector("h3")?.textContent).toBe("Kitchen");
    expect(staleSpace.querySelector(".tws-underlag-source")?.textContent).toBe(
      t("schedules.builder.source.spaces"),
    );
    const staleSpaceNotice = staleSpace.querySelector<HTMLElement>(".tws-underlag-notice");
    expect(staleSpaceNotice?.dataset.noticeCode).toBe("staleSource");
    expect(staleSpaceNotice?.textContent).toBe(
      t("takeoffWorkspace.inspector.notice.staleSourceId", { id: kitchen.id }),
    );
    expect(staleSpace.querySelector(".tws-underlag-space-area")).toBeNull();
    expect(staleSpace.querySelector(".tws-underlag-included .tws-underlag-none")?.textContent).toBe(
      t("takeoffWorkspace.inspector.includedEmpty"),
    );

    const measureProject = spaceProject("project_insp_direct_measure");
    area(measureProject, "item_slab", { label: "Slab" });
    area(measureProject, "item_other", { label: "Other" });
    const measurementSchedule = addScheduleEntry(
      measureProject,
      "sched_direct_measure",
      "Measurements",
      "measurements",
      { columns: MEASUREMENT_COLUMNS },
    );
    const normal = compute(measureProject, measurementSchedule);
    removeItem(measureProject, measureLayerId(measureProject), "item_slab");
    const staleItem = directInspector({
      project: measureProject,
      schedule: measurementSchedule,
      view: normal.resolved,
      result: normal.result,
      rowId: "measurement:item_slab",
    });
    expect(staleItem.querySelector("h3")?.textContent).toBe("Slab");
    const staleItemNotice = staleItem.querySelector<HTMLElement>(".tws-underlag-notice");
    expect(staleItemNotice?.dataset.noticeCode).toBe("staleSource");
    expect(staleItemNotice?.textContent).toBe(
      t("takeoffWorkspace.inspector.notice.staleSourceId", { id: "item_slab" }),
    );
    expect(staleItem.querySelector(".tws-underlag-included .tws-underlag-entry")).toBeNull();

    const ghost = directInspector({
      project: measureProject,
      schedule: measurementSchedule,
      view: normal.resolved,
      result: normal.result,
      rowId: "measurement:item_ghost",
    });
    expect(ghost.querySelector("h3")?.textContent).toBe(
      t("takeoffWorkspace.inspector.staleTitle", { id: "item_ghost" }),
    );
    expect(ghost.querySelector<HTMLElement>(".tws-underlag-notice")?.dataset.noticeCode).toBe(
      "staleSource",
    );

    const filtered = compute(measureProject, measurementSchedule, { search: "no match" });
    const notInResult = directInspector({
      project: measureProject,
      schedule: measurementSchedule,
      view: filtered.resolved,
      result: filtered.result,
      rowId: "measurement:item_other",
    });
    expect(notInResult.querySelector("h3")?.textContent).toBe("Other");
    expect(notInResult.querySelector<HTMLElement>(".tws-underlag-notice")?.dataset.noticeCode).toBe(
      "rowNotInResult",
    );
    expect(
      notInResult.querySelector(".tws-underlag-included .tws-underlag-entry-label")?.textContent,
    ).toBe("Other");

    const empty = directInspector({
      project: measureProject,
      schedule: measurementSchedule,
      view: filtered.resolved,
      result: filtered.result,
      rowId: "  ",
    });
    expect(empty.querySelector(".tws-underlag-empty")?.textContent).toBe(
      t("takeoffWorkspace.inspector.emptyNoRow"),
    );
    const noSchedule = directInspector({
      project: measureProject,
      schedule: null,
      rowId: "measurement:item_other",
    });
    expect(noSchedule.querySelector(".tws-underlag-empty")?.textContent).toBe(
      t("takeoffWorkspace.inspector.emptyNoSchedule"),
    );
  });

  it("updates inspector on schedule switch from measurement to space rows without mutation", () => {
    const project = spaceProject("project_insp_switch");
    length(project, "item_wall", { label: "Wall" });
    room(project, "space_kitchen", "Kitchen");
    addScheduleEntry(project, "sched_m", "Measurements", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    addScheduleEntry(project, "sched_s", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(q(".tws-underlag-source")?.textContent).toBe(t("schedules.builder.source.measurements"));
    expect(inspectorElement(mounted).querySelector("h3")?.textContent).toBe("Wall");
    scheduleView(mounted)
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_s"]')!
      .click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_s");
    expect(mounted.controller.session.selectedRowIds).toEqual(["space:space_kitchen"]);
    expect(q(".tws-underlag-source")?.textContent).toBe(t("schedules.builder.source.spaces"));
    expect(inspectorElement(mounted).querySelector("h3")?.textContent).toBe("Kitchen");
    expect(q(".tws-underlag-space-area")).toBeTruthy();
    expect(snapshot()).toEqual(before);
  });
});
